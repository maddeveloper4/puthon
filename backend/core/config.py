import os
from pydantic_settings import BaseSettings, SettingsConfigDict
from typing import Optional


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), ".env"),
        env_file_encoding="utf-8",
        extra="ignore"
    )

    # Database Settings (Update to your Supabase DB URL in .env)
    DATABASE_URL: str = "postgresql://postgres:vicky7512@localhost:5432/csv_processor"

    # Security Settings
    JWT_SECRET: str = "supersecretjwtkeyforcsvorderprocessingapp12345"
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 1440  # 24 hours

    # Supabase / AWS S3 Settings
    # Use Supabase Storage settings here
    AWS_ACCESS_KEY_ID: str = "test"
    AWS_SECRET_ACCESS_KEY: str = "test"
    AWS_REGION: str = "us-east-1"
    AWS_S3_BUCKET: str = "csv-bucket"

    # Supabase S3 endpoint (e.g., https://<project-id>.supabase.co/storage/v1/s3)
    AWS_ENDPOINT_URL: Optional[str] = None
    # Custom Endpoint for Presigned URL generation for client access if different (optional)
    AWS_PUBLIC_ENDPOINT_URL: Optional[str] = None


settings = Settings()

