from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from app.api.deps import get_current_user
from app.api.v1.platform import require_platform_admin
from app.db.session import get_db
from app.models.organization import Organization
from app.models.membership import Membership
from app.models.invitation import Invitation
from app.models.user import User

router = APIRouter(prefix="/platform", tags=["V2 platform"])

@router.get("/organizations")
async def list_all_organizations(search: str | None = Query(default=None, max_length=160), status_filter: str = Query(default="all", alias="status"), db: AsyncSession = Depends(get_db), user: User = Depends(get_current_user)):
    await require_platform_admin(db, user.id)
    if status_filter not in {"all", "active", "suspended"}:
        raise HTTPException(status_code=400, detail="Status must be all, active, or suspended")
    stmt = select(Organization, func.count(Membership.id).label("member_count")).outerjoin(Membership, Membership.organization_id == Organization.id).group_by(Organization.id)
    if status_filter == "active": stmt = stmt.where(Organization.is_active.is_(True))
    if status_filter == "suspended": stmt = stmt.where(Organization.is_active.is_(False))
    if search and search.strip(): stmt = stmt.where(Organization.name.ilike(f"%{search.strip()}%"))
    rows = (await db.execute(stmt.order_by(Organization.created_at.desc()))).all()
    result = []
    ids = [org.id for org, _ in rows]
    if not ids:
        return result
    owners = (await db.execute(select(Membership.organization_id, User.full_name, User.email)
        .join(User, Membership.user_id == User.id)
        .where(Membership.organization_id.in_(ids), Membership.role == "owner")
        .order_by(Membership.organization_id, Membership.created_at, Membership.id))).all()
    pending = (await db.execute(select(Invitation.organization_id, Invitation.email)
        .where(Invitation.organization_id.in_(ids), Invitation.role == "owner", Invitation.status == "pending")
        .order_by(Invitation.organization_id, Invitation.created_at.desc(), Invitation.id))).all()
    owner_map, pending_map = {}, {}
    for org_id, name, email in owners:
        owner_map.setdefault(org_id, (name, email))
    for org_id, email in pending:
        pending_map.setdefault(org_id, email)
    for org, count in rows:
        name, email = owner_map.get(org.id, (None, pending_map.get(org.id)))
        result.append({"id": str(org.id), "name": org.name, "slug": org.slug, "created_at": org.created_at, "is_active": org.is_active, "member_count": count, "owner_name": name, "owner_email": email})
    return result

