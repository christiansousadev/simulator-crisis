"""Provision a generated 256-bit access key. Only its digest is written to disk."""
import argparse
import hashlib
import re
import secrets
from pathlib import Path


def digest(key: str) -> str:
    return hashlib.sha256(key.encode()).hexdigest()


def issue(directory: Path, account: str, rotate: bool = False) -> str:
    if not re.fullmatch(r"[a-z][a-z0-9_-]{0,31}", account):
        raise ValueError("Use a lowercase account name with letters, numbers, _ or -")
    directory.mkdir(parents=True, exist_ok=True)
    path = directory / f"{account}.sha256"
    if path.exists() != rotate:
        raise ValueError("Choose a new account or use --rotate for an existing account")
    key = secrets.token_urlsafe(32)
    with path.open("w" if rotate else "x", encoding="ascii") as file:
        file.write(digest(key))
    return key


def read_accounts(directory: Path) -> dict[str, str]:
    accounts = {}
    for path in directory.glob("*.sha256"):
        value = path.read_text(encoding="ascii").strip()
        if (not re.fullmatch("[a-z][a-z0-9_-]{0,31}", path.stem)
                or not re.fullmatch("[0-9a-f]{64}", value) or value in accounts):
            raise ValueError("Invalid or duplicate account")
        accounts[value] = path.stem
    if not accounts:
        raise ValueError("Provision accounts before starting the hosted server")
    return accounts


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("account")
    parser.add_argument("--rotate", action="store_true")
    parser.add_argument("--directory", type=Path, default=Path("deploy/accounts"))
    args = parser.parse_args()
    print(issue(args.directory, args.account, args.rotate))
