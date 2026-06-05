import uuid
from sqlalchemy import Column, String, Integer, Numeric, DateTime, ForeignKey, UniqueConstraint
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship
from core.database import Base

class Order(Base):
    __tablename__ = "orders"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    job_id = Column(UUID(as_uuid=True), ForeignKey("jobs.id", ondelete="CASCADE"), nullable=False)
    external_order_id = Column(String(255), nullable=False)
    customer_email = Column(String(255), nullable=False)
    product_sku = Column(String(255), nullable=False)
    quantity = Column(Integer, nullable=False)
    unit_price_inr = Column(Numeric(12, 2), nullable=False)
    ordered_at = Column(DateTime(timezone=True), nullable=False)

    job = relationship("Job", back_populates="orders")

    __table_args__ = (
        UniqueConstraint("job_id", "external_order_id", name="uq_job_external_order"),
    )
