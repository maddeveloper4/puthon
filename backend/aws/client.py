import logging
import boto3
from botocore.config import Config
from core.config import settings

logger = logging.getLogger(__name__)


def get_s3_client():
    kwargs = {
        "region_name": settings.AWS_REGION,
        "aws_access_key_id": settings.AWS_ACCESS_KEY_ID,
        "aws_secret_access_key": settings.AWS_SECRET_ACCESS_KEY,
    }
    if settings.AWS_ENDPOINT_URL:
        kwargs["endpoint_url"] = settings.AWS_ENDPOINT_URL
        kwargs["config"] = Config(
            signature_version="s3v4",
            s3={"addressing_style": "path"},
        )
    return boto3.client("s3", **kwargs)


def generate_presigned_upload_url(s3_key: str, expires_in: int = 3600) -> str:
    s3_client = get_s3_client()
    try:
        url = s3_client.generate_presigned_url(
            ClientMethod="put_object",
            Params={
                "Bucket": settings.AWS_S3_BUCKET,
                "Key": s3_key,
                "ContentType": "text/csv",
            },
            ExpiresIn=expires_in,
            HttpMethod="PUT",
        )
        # Rewrite the internal endpoint to the public-facing URL so the browser
        # can reach it (relevant for LocalStack or private Supabase endpoints).
        if settings.AWS_PUBLIC_ENDPOINT_URL and settings.AWS_ENDPOINT_URL:
            url = url.replace(settings.AWS_ENDPOINT_URL, settings.AWS_PUBLIC_ENDPOINT_URL)

        logger.info(f"Generated presigned PUT URL for key={s3_key} (expires_in={expires_in}s)")
        return url
    except Exception as exc:
        logger.error(
            f"Failed to generate presigned URL for key={s3_key}. "
            f"endpoint={settings.AWS_ENDPOINT_URL} bucket={settings.AWS_S3_BUCKET} error={exc}"
        )
        raise


def s3_object_exists(s3_key: str) -> bool:
    s3_client = get_s3_client()
    try:
        s3_client.head_object(Bucket=settings.AWS_S3_BUCKET, Key=s3_key)
        logger.info(f"Storage object exists: bucket={settings.AWS_S3_BUCKET} key={s3_key}")
        return True
    except Exception as exc:
        logger.warning(
            f"Storage object NOT found or unreachable: "
            f"bucket={settings.AWS_S3_BUCKET} key={s3_key} error={exc}"
        )
        return False
