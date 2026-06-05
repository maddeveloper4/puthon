import csv
import logging
import re
import time
from datetime import datetime, timezone
from uuid import UUID, uuid4

from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger("csv_worker")

import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from core.config import settings
from core.database import SessionLocal
from models.job import Job
from models.order import Order
from models.job_error import JobError
from aws.client import get_s3_client

EMAIL_REGEX = re.compile(r"^[a-zA-Z0-9_.+-]+@[a-zA-Z0-9-]+\.[a-zA-Z0-9-.]+$")
SKU_REGEX = re.compile(r"^SKU-[A-Z0-9-]+$")

POLL_INTERVAL = 5   # seconds between empty-queue polls
BATCH_SIZE = 1000   # rows per DB flush


def validate_row(row, row_number):
    if len(row) != 6:
        return None, f"Invalid number of columns. Expected 6, got {len(row)}."

    ext_order_id, email, sku, qty_str, price_str, date_str = [
        val.strip() for val in row
    ]
    errors = []

    if not ext_order_id:
        errors.append("external_order_id cannot be empty")

    if not EMAIL_REGEX.match(email):
        errors.append(f"customer_email '{email}' is not a valid email address")

    if not SKU_REGEX.match(sku):
        errors.append(f"product_sku '{sku}' does not match pattern '^SKU-[A-Z0-9-]+$'")

    try:
        quantity = int(qty_str)
        if quantity <= 0:
            errors.append(f"quantity '{qty_str}' must be greater than 0")
    except ValueError:
        errors.append(f"quantity '{qty_str}' is not a valid integer")
        quantity = None

    try:
        price = float(price_str)
        if price <= 0:
            errors.append(f"unit_price_inr '{price_str}' must be greater than 0")
    except ValueError:
        errors.append(f"unit_price_inr '{price_str}' is not a valid number")
        price = None

    try:
        dt_str = date_str
        if dt_str.endswith("Z"):
            dt_str = dt_str[:-1] + "+00:00"
        ordered_at = datetime.fromisoformat(dt_str)
    except ValueError:
        errors.append(f"ordered_at '{date_str}' is not a valid ISO datetime")
        ordered_at = None

    if errors:
        return None, "; ".join(errors)

    return {
        "external_order_id": ext_order_id,
        "customer_email": email,
        "product_sku": sku,
        "quantity": quantity,
        "unit_price_inr": price,
        "ordered_at": ordered_at,
    }, None


def _flush_orders(db: Session, orders: list, job_id: UUID):
    if not orders:
        return
    stmt = insert(Order).values(orders)
    stmt = stmt.on_conflict_do_nothing(constraint="uq_job_external_order")
    db.execute(stmt)
    logger.info(f"[{job_id}] Flushed {len(orders)} valid order(s) to DB")


def _flush_errors(db: Session, errors: list, job_id: UUID):
    if not errors:
        return
    db.bulk_insert_mappings(JobError, errors)
    logger.info(f"[{job_id}] Flushed {len(errors)} validation error(s) to DB")


def process_job(job_id: UUID):
    """Download, validate, and store a single CSV job. Called from the poll loop."""
    logger.info(f"[{job_id}] process_job entered")
    db = SessionLocal()
    try:
        # Re-acquire the row under FOR UPDATE so we have a fresh session lock.
        # main() already committed status='processing', so this query must find it.
        job = (
            db.query(Job)
            .filter(Job.id == job_id, Job.status == "processing")
            .with_for_update()
            .first()
        )
        if not job:
            # FIX (Bug 3): silent return left jobs stuck in 'processing'. Now we
            # attempt to mark it failed so it is not abandoned permanently.
            logger.error(
                f"[{job_id}] Could not lock job in 'processing' state. "
                "This should not happen — marking failed to avoid a permanent stuck state."
            )
            fallback = db.query(Job).filter(Job.id == job_id).first()
            if fallback and fallback.status == "processing":
                fallback.status = "failed"
                fallback.completed_at = datetime.now(timezone.utc)
                db.add(
                    JobError(
                        job_id=job_id,
                        row_number=0,
                        error_message="Worker lost the job lock immediately after acquiring it.",
                    )
                )
                db.commit()
                logger.info(f"[{job_id}] Marked as failed (lock recovery)")
            db.close()
            return

        logger.info(f"[{job_id}] Job locked. s3_key={job.s3_key}")

        success_count = 0
        error_count = 0
        valid_orders: list = []
        invalid_errors: list = []

        try:
            # --- Storage download ---
            logger.info(
                f"[{job_id}] Downloading CSV from storage. "
                f"endpoint={settings.AWS_ENDPOINT_URL or 'AWS default'} "
                f"bucket={settings.AWS_S3_BUCKET} key={job.s3_key}"
            )
            s3_client = get_s3_client()
            response = s3_client.get_object(Bucket=settings.AWS_S3_BUCKET, Key=job.s3_key)
            body = response["Body"]
            logger.info(f"[{job_id}] CSV download succeeded. Starting row processing...")

            # --- Streaming parse ---
            def decode_lines():
                for line in body.iter_lines():
                    if line:
                        yield line.decode("utf-8")

            reader = csv.reader(decode_lines())
            row_num = 0

            for row in reader:
                row_num += 1

                if row_num == 1 and len(row) > 0 and row[0].strip() == "external_order_id":
                    logger.info(f"[{job_id}] Header row detected and skipped")
                    continue

                order_data, err_msg = validate_row(row, row_num)

                if err_msg:
                    error_count += 1
                    invalid_errors.append(
                        {
                            "job_id": job.id,
                            "row_number": row_num,
                            "error_message": err_msg,
                            "created_at": datetime.now(timezone.utc),
                        }
                    )
                    logger.debug(f"[{job_id}] Row {row_num} INVALID: {err_msg}")
                else:
                    success_count += 1
                    order_data["job_id"] = job.id
                    order_data["id"] = uuid4()
                    valid_orders.append(order_data)

                # Flush intermediate batches
                if len(valid_orders) >= BATCH_SIZE:
                    _flush_orders(db, valid_orders, job.id)
                    valid_orders.clear()

                if len(invalid_errors) >= BATCH_SIZE:
                    _flush_errors(db, invalid_errors, job.id)
                    invalid_errors.clear()

                if row_num % 1000 == 0:
                    logger.info(
                        f"[{job_id}] Progress: {row_num} rows processed "
                        f"(success={success_count}, errors={error_count})"
                    )

            logger.info(
                f"[{job_id}] CSV parsing complete. "
                f"total_data_rows={row_num - (1 if row_num > 0 else 0)} "
                f"success={success_count} errors={error_count}"
            )

            # Flush remainder
            _flush_orders(db, valid_orders, job.id)
            _flush_errors(db, invalid_errors, job.id)
            valid_orders.clear()
            invalid_errors.clear()

            # --- Final status update ---
            total_count = success_count + error_count
            job.total_rows = total_count
            job.success_rows = success_count
            job.error_rows = error_count
            job.completed_at = datetime.now(timezone.utc)

            if total_count == 0:
                # FIX (Bug 4): empty CSV used to set status=failed silently
                job.status = "failed"
                db.add(
                    JobError(
                        job_id=job.id,
                        row_number=0,
                        error_message="CSV file is empty or contains only a header row. No data rows were found.",
                    )
                )
                logger.warning(f"[{job_id}] CSV was empty — no data rows found")
            elif error_count == 0:
                job.status = "completed"
            elif success_count > 0:
                job.status = "partial_success"
            else:
                job.status = "failed"

            db.commit()
            logger.info(
                f"[{job_id}] Job DONE: status={job.status} "
                f"total={total_count} success={success_count} errors={error_count} "
                f"completed_at={job.completed_at}"
            )

        except Exception as exc:
            db.rollback()
            logger.exception(f"[{job_id}] Fatal error during processing: {exc}")
            try:
                job = db.query(Job).filter(Job.id == job_id).first()
                if job:
                    job.status = "failed"
                    job.completed_at = datetime.now(timezone.utc)
                    db.add(
                        JobError(
                            job_id=job.id,
                            row_number=0,
                            error_message=f"Fatal exception: {exc}",
                        )
                    )
                    db.commit()
                    logger.info(f"[{job_id}] Marked as failed after fatal exception")
            except Exception as inner_exc:
                logger.error(f"[{job_id}] Could not save failure state: {inner_exc}")

    finally:
        # FIX (Bug 2): moved db.close() to a top-level finally so it always runs,
        # even if the FOR UPDATE query, the started_at commit, or any other step throws.
        db.close()


def _verify_connectivity():
    """Crash-fast on startup if DB or storage is unreachable."""
    logger.info("Checking database connectivity...")
    try:
        db = SessionLocal()
        from sqlalchemy import text
        db.execute(text("SELECT 1"))
        db.close()
        logger.info("Database connection OK")
    except Exception as exc:
        logger.error(f"Database connection FAILED: {exc}")
        logger.error(
            "Check DATABASE_URL in your .env. "
            "For Supabase, the URL looks like: "
            "postgresql://postgres.[ref]:[password]@aws-0-[region].pooler.supabase.com:5432/postgres"
        )
        raise

    logger.info("Checking storage (S3/Supabase) connectivity...")
    try:
        s3_client = get_s3_client()
        s3_client.list_buckets()
        logger.info("Storage connection OK")
    except Exception as exc:
        logger.warning(
            f"Storage connectivity check failed: {exc}. "
            "CSV downloads will fail. "
            "Check AWS_ENDPOINT_URL, AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, AWS_S3_BUCKET."
        )


def main():
    logger.info("=" * 60)
    logger.info("CSV Order Processing Worker — Starting")
    logger.info("=" * 60)
    logger.info(f"  DATABASE_URL : {settings.DATABASE_URL[:50]}...")
    logger.info(f"  Storage endpoint : {settings.AWS_ENDPOINT_URL or 'AWS default (no endpoint override)'}")
    logger.info(f"  Bucket : {settings.AWS_S3_BUCKET}")
    logger.info(f"  Poll interval : {POLL_INTERVAL}s")
    logger.info(f"  Batch size : {BATCH_SIZE}")
    logger.info("=" * 60)

    _verify_connectivity()

    logger.info("Poll loop started. Waiting for jobs with status='uploaded'...")

    while True:
        db = None
        try:
            db = SessionLocal()

            job = (
                db.query(Job)
                .filter(Job.status == "uploaded")
                .with_for_update(skip_locked=True)
                .first()
            )

            if job:
                job_id = job.id  # UUID
                logger.info(f"[{job_id}] Job picked up from queue (s3_key={job.s3_key})")

                # Transition to 'processing' before releasing the session.
                # FIX (Bug 2): started_at is set ONLY here; process_job no longer
                # overwrites it, so the value reflects when the poll loop first
                # grabbed the job — not when the second session was opened.
                job.status = "processing"
                job.started_at = datetime.now(timezone.utc)
                db.commit()
                logger.info(f"[{job_id}] Status → processing, started_at={job.started_at}")
                db.close()
                db = None

                process_job(job_id)

            else:
                db.close()
                db = None
                logger.debug("No uploaded jobs found. Sleeping...")
                time.sleep(POLL_INTERVAL)

        except Exception as exc:
            logger.error(f"Error in poll loop: {exc}", exc_info=True)
            if db:
                try:
                    db.close()
                except Exception:
                    pass
            time.sleep(2)


if __name__ == "__main__":
    main()
