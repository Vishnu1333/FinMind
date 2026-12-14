from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from pydantic import BaseModel
from datetime import datetime

from .. import models, db as database
from ..dependencies import get_current_user

router = APIRouter()

class BusinessResponse(BaseModel):
    id: int
    name: str
    created_at: datetime

    class Config:
        orm_mode = True

@router.get('/business', response_model=BusinessResponse)
def get_business(current_user: models.User = Depends(get_current_user), db: Session = Depends(database.get_db)):
    business = db.query(models.Business).filter(models.Business.id == current_user.business_id).first()
    if not business:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Business not found")
    return business


def _sample_status(db: Session, business_id: int) -> dict:
    from ..services.provisioning_service import ProvisioningService
    service = ProvisioningService(db)
    accounts = service.sample_accounts(business_id)
    cards = service.sample_cards(business_id)
    return {
        # Fully loaded only when every part is there; an older set without
        # cards shows "Load" again so the cards can be added.
        "loaded": bool(accounts) and bool(cards),
        "accounts": len(accounts),
        "transactions": sum(len(a.transactions) for a in accounts),
        "cards": len(cards),
    }


@router.get('/business/sample-data')
def sample_data_status(current_user: models.User = Depends(get_current_user), db: Session = Depends(database.get_db)):
    """Whether this business has the example data loaded."""
    return _sample_status(db, current_user.business_id)


@router.post('/business/sample-data')
def add_sample_data(current_user: models.User = Depends(get_current_user), db: Session = Depends(database.get_db)):
    """Add example accounts and six months of transactions to the signed-in
    user's own business, for a demo or review. Added once; remove with DELETE."""
    from ..services.provisioning_service import ProvisioningService
    business = db.query(models.Business).filter(models.Business.id == current_user.business_id).first()
    if not business:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Business not found")
    service = ProvisioningService(db)
    if service.sample_accounts(business.id) and service.sample_cards(business.id):
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Sample data is already loaded.")
    service.add_sample_data(business, current_user)
    return _sample_status(db, business.id)


@router.delete('/business/sample-data')
def remove_sample_data(current_user: models.User = Depends(get_current_user), db: Session = Depends(database.get_db)):
    """Remove the example accounts and everything recorded in them. Accounts the
    user added themselves are never touched."""
    from ..services.provisioning_service import ProvisioningService
    removed = ProvisioningService(db).remove_sample_data(current_user.business_id)
    return {"removed": removed, **_sample_status(db, current_user.business_id)}
