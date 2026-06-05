from pydantic import BaseModel, EmailStr, Field
from datetime import datetime
from uuid import UUID

class UserSignup(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=6, description="Password must be at least 6 characters")

class UserLogin(BaseModel):
    email: EmailStr
    password: str

class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"

class TokenData(BaseModel):
    email: str | None = None
    user_id: str | None = None

class UserOut(BaseModel):
    id: UUID
    email: EmailStr
    created_at: datetime

    model_config = {
        "from_attributes": True
    }
