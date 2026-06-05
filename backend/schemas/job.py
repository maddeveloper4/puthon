from pydantic import BaseModel
from datetime import datetime
from uuid import UUID
from typing import Optional

class JobOut(BaseModel):
    id: UUID
    user_id: UUID
    s3_key: str
    status: str
    total_rows: int
    success_rows: int
    error_rows: int
    created_at: datetime
    started_at: Optional[datetime] = None
    completed_at: Optional[datetime] = None

    model_config = {
        "from_attributes": True
    }

class JobErrorOut(BaseModel):
    id: UUID
    job_id: UUID
    row_number: int
    error_message: str
    created_at: datetime

    model_config = {
        "from_attributes": True
    }
