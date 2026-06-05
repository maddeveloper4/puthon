import logging
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from uuid import UUID, uuid4
from core.database import get_db
from api.deps import get_current_user
from models.user import User
from models.job import Job
from schemas.upload import UploadInitRequest, UploadInitResponse, UploadCompleteResponse
from aws.client import generate_presigned_upload_url, s3_object_exists


logger = logging.getLogger(__name__)
router = APIRouter()


@router.post("/init", response_model=UploadInitResponse)
def init_upload(
    payload: UploadInitRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        job_id = uuid4()
        s3_key = f"uploads/{current_user.id}/{job_id}/{payload.file_name}"

        try:
            upload_url = generate_presigned_upload_url(s3_key, expires_in=3600)
        except Exception as e:
            logger.error(f"Error creating presigned URL for upload: {e}")
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="Failed to generate storage upload URL",
            )

        job = Job(id=job_id, user_id=current_user.id, s3_key=s3_key, status="pending")
        db.add(job)
        db.commit()

        return {"job_id": job.id, "upload_url": upload_url, "expires_in": 3600}
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Unexpected error during upload init: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to initialize upload: {str(e)}",
        )


@router.post("/{job_id}/complete", response_model=UploadCompleteResponse)
def complete_upload(
    job_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        job = db.query(Job).filter(Job.id == job_id, Job.user_id == current_user.id).first()
        if not job:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND, detail="Job not found"
            )

        if job.status != "pending":
            return {"message": "processing queued"}

        if not s3_object_exists(job.s3_key):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="File has not been uploaded to storage yet",
            )

        job.status = "uploaded"
        db.commit()

        return {"message": "processing queued"}
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Unexpected error during upload completion: {e}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to complete upload: {str(e)}",
        )
