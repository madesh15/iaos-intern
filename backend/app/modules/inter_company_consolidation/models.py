from typing import Optional
from sqlalchemy import String, Text, Float, Integer, Boolean, ForeignKey
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base
from app.core.tenancy import TenantMixin


class InterCompanyConsolidationRegistry(Base, TenantMixin):
    __tablename__ = "mod_icc_registry"

    id: Mapped[int] = mapped_column(primary_key=True)
    registry_type: Mapped[str] = mapped_column(String(100), index=True)
    title: Mapped[str] = mapped_column(String(255))
    identifier: Mapped[str] = mapped_column(String(255), default="")
    status: Mapped[str] = mapped_column(String(100), default="Pending")
    date_value: Mapped[str] = mapped_column(String(100), default="")
    remarks: Mapped[str] = mapped_column(Text, default="")
    is_deleted: Mapped[bool] = mapped_column(Boolean, default=False)


class InterCompanyTransaction(Base, TenantMixin):
    __tablename__ = "mod_icc_transactions"

    id: Mapped[int] = mapped_column(primary_key=True)
    sub_page: Mapped[str] = mapped_column(String(100), index=True)
    entity_a: Mapped[str] = mapped_column(String(255))
    entity_b: Mapped[str] = mapped_column(String(255), default="")
    amount_a: Mapped[float] = mapped_column(Float, default=0.0)
    amount_b: Mapped[float] = mapped_column(Float, default=0.0)
    currency: Mapped[str] = mapped_column(String(50), default="INR")
    variance: Mapped[float] = mapped_column(Float, default=0.0)
    rate: Mapped[float] = mapped_column(Float, default=1.0)
    status: Mapped[str] = mapped_column(String(100), default="Open")
    is_deleted: Mapped[bool] = mapped_column(Boolean, default=False)


class InterCompanyException(Base, TenantMixin):
    __tablename__ = "mod_icc_exceptions"

    id: Mapped[int] = mapped_column(primary_key=True)
    sub_page: Mapped[str] = mapped_column(String(100), index=True)
    rule_violated: Mapped[str] = mapped_column(String(255))
    severity: Mapped[str] = mapped_column(String(50), default="Medium")  # 'Low', 'Medium', 'High'
    status: Mapped[str] = mapped_column(String(50), default="Open")      # 'Open', 'Under Review', 'Resolved'
    notes: Mapped[str] = mapped_column(Text, default="")
    is_deleted: Mapped[bool] = mapped_column(Boolean, default=False)


class InterCompanyGroupStructure(Base, TenantMixin):
    __tablename__ = "mod_icc_group_structure"

    id: Mapped[int] = mapped_column(primary_key=True)
    parent_id: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    entity_name: Mapped[str] = mapped_column(String(255))
    entity_type: Mapped[str] = mapped_column(String(100))  # Parent, Subsidiary, Associate, Joint Venture
    ownership_pct: Mapped[float] = mapped_column(Float, default=100.0)
    consolidation_method: Mapped[str] = mapped_column(String(100), default="Full")  # Full, Equity, Proportionate, None
    is_deleted: Mapped[bool] = mapped_column(Boolean, default=False)


class InterCompanyAuditLog(Base, TenantMixin):
    __tablename__ = "mod_icc_audit_logs"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_email: Mapped[str] = mapped_column(String(255))
    action: Mapped[str] = mapped_column(String(255))
    entity_type: Mapped[str] = mapped_column(String(100))
    entity_id: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    details: Mapped[str] = mapped_column(Text, default="")
