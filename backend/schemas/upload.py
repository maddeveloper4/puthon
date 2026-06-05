from pydantic import BaseModel
from uuid import UUID

class UploadInitRequest(BaseModel):
    file_name: str

class UploadInitResponse(BaseModel):
    job_id: UUID
    upload_url: str
    expires_in: int = 3600

class UploadCompleteResponse(BaseModel):
    message: str
