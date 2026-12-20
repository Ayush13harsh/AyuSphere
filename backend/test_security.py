import bcrypt

from app.core.security import BCRYPT_ROUNDS, get_password_hash, needs_rehash, verify_password


def test_new_hashes_use_the_current_cost_and_older_ones_are_flagged():
    fresh = get_password_hash("Abcdefg1")
    assert f"${BCRYPT_ROUNDS:02d}$" in fresh
    assert verify_password("Abcdefg1", fresh) and not needs_rehash(fresh)
    # An account saved before the change (cost 12) still signs in and is marked for an upgrade.
    import base64, hashlib
    digest = base64.b64encode(hashlib.sha256(b"Abcdefg1").digest())
    older = "bcrypt-sha256:" + bcrypt.hashpw(digest, bcrypt.gensalt(12)).decode()
    assert verify_password("Abcdefg1", older) and needs_rehash(older)
    legacy = bcrypt.hashpw(b"Abcdefg1", bcrypt.gensalt(4)).decode()
    assert verify_password("Abcdefg1", legacy) and needs_rehash(legacy)
