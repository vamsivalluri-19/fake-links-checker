import json
import os
from pathlib import Path
from typing import Any, Dict, Optional

from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent
load_dotenv(BASE_DIR / ".env")


def _normalize_username(raw: Optional[str]) -> str:
    return (raw or "").strip().lstrip("@").replace(" ", "")


def _session_file(username: str) -> Path:
    return BASE_DIR / f"{username}.session"


def _apply_instagram_cookies(loader, sessionid: str, csrftoken: str) -> None:
    if sessionid:
        loader.context._session.cookies.set("sessionid", sessionid, domain=".instagram.com")
    if csrftoken:
        loader.context._session.cookies.set("csrftoken", csrftoken, domain=".instagram.com")

    for env_name, cookie_name in [
        ("INSTAGRAM_DATR", "datr"),
        ("INSTAGRAM_DPR", "dpr"),
        ("INSTAGRAM_DS_USER_ID", "ds_user_id"),
        ("INSTAGRAM_IG_DID", "ig_did"),
        ("INSTAGRAM_IG_NRCB", "ig_nrcb"),
        ("INSTAGRAM_MID", "mid"),
        ("INSTAGRAM_PS_L", "ps_l"),
        ("INSTAGRAM_PS_N", "ps_n"),
        ("INSTAGRAM_RUR", "rur"),
        ("INSTAGRAM_WD", "wd"),
    ]:
        value = (os.getenv(env_name) or "").strip()
        if value:
            loader.context._session.cookies.set(cookie_name, value, domain=".instagram.com")


def _build_summary() -> Dict[str, Any]:
    username = _normalize_username(os.getenv("INSTAGRAM_USERNAME") or os.getenv("IG_USERNAME"))
    password = (os.getenv("INSTAGRAM_PASSWORD") or os.getenv("IG_PASSWORD") or "").strip()
    sessionid = (os.getenv("INSTAGRAM_SESSIONID") or "").strip()
    csrftoken = (os.getenv("INSTAGRAM_CSRFTOKEN") or "").strip()

    summary: Dict[str, Any] = {
        "username_configured": bool(username),
        "password_configured": bool(password),
        "sessionid_configured": bool(sessionid),
        "csrftoken_configured": bool(csrftoken),
        "session_file": str(_session_file(username)) if username else "",
        "session_file_exists": _session_file(username).exists() if username else False,
        "status": "not_checked",
        "login_method": "none",
        "detail": "",
        "logged_in_as": "",
    }

    try:
        import instaloader

        def sanitize_login_error(message: str) -> str:
            lowered = message.lower()
            if "checkpoint required" in lowered or "/challenge/" in lowered:
                return (
                    "Instagram checkpoint required. The challenge page usually will not open as a "
                    "standalone link. Open Instagram in the app or a normal browser session that is "
                    "already signed into this account, complete the verification there, then retry."
                )
            return message

        loader = instaloader.Instaloader(
            download_pictures=False,
            download_videos=False,
            download_comments=False,
            save_metadata=False,
            quiet=True,
            max_connection_attempts=1,
            request_timeout=12,
        )

        if username and summary["session_file_exists"]:
            try:
                loader.load_session_from_file(username, filename=str(_session_file(username)))
                logged = loader.test_login()
                if logged:
                    summary["status"] = "ok"
                    summary["login_method"] = "session_file"
                    summary["logged_in_as"] = str(logged)
                    summary["detail"] = "Loaded Instagram session file successfully."
                    return summary
            except Exception as exc:
                summary["detail"] = f"Session file login failed: {sanitize_login_error(str(exc))}"

        if sessionid:
            try:
                _apply_instagram_cookies(loader, sessionid, csrftoken)
                logged = loader.test_login()
                if logged:
                    summary["status"] = "ok"
                    summary["login_method"] = "sessionid"
                    summary["logged_in_as"] = str(logged)
                    summary["detail"] = "Session cookie auth succeeded."
                    if username:
                        try:
                            loader.save_session_to_file(username, filename=str(_session_file(username)))
                        except Exception:
                            pass
                    return summary
            except Exception as exc:
                summary["detail"] = f"Session cookie auth failed: {sanitize_login_error(str(exc))}"

        if username and password:
            try:
                loader.login(username, password)
                logged = loader.test_login()
                if logged:
                    summary["status"] = "ok"
                    summary["login_method"] = "username_password"
                    summary["logged_in_as"] = str(logged)
                    summary["detail"] = "Username/password login succeeded."
                    try:
                        loader.save_session_to_file(username, filename=str(_session_file(username)))
                    except Exception:
                        pass
                    return summary
                summary["status"] = "failed"
                summary["detail"] = "Username/password flow ran but Instagram did not return logged-in user."
                return summary
            except Exception as exc:
                summary["status"] = "failed"
                summary["detail"] = f"Username/password login failed: {sanitize_login_error(str(exc))}"
                return summary

        summary["status"] = "failed"
        summary["detail"] = "No valid auth path configured. Provide session cookie or username/password."
        return summary
    except Exception as exc:
        summary["status"] = "error"
        summary["detail"] = f"Auth checker failed to initialize: {exc}"
        return summary


def _probe_profile(target_username: str) -> Dict[str, Any]:
    target_username = _normalize_username(target_username)
    if not target_username:
        return {"probe": "skipped", "detail": "No target username provided."}

    username = _normalize_username(os.getenv("INSTAGRAM_USERNAME") or os.getenv("IG_USERNAME"))
    sessionid = (os.getenv("INSTAGRAM_SESSIONID") or "").strip()
    csrftoken = (os.getenv("INSTAGRAM_CSRFTOKEN") or "").strip()

    try:
        import instaloader

        loader = instaloader.Instaloader(
            download_pictures=False,
            download_videos=False,
            download_comments=False,
            save_metadata=False,
            quiet=True,
            max_connection_attempts=1,
            request_timeout=12,
        )

        if username and _session_file(username).exists():
            loader.load_session_from_file(username, filename=str(_session_file(username)))
        elif sessionid:
            _apply_instagram_cookies(loader, sessionid, csrftoken)

        profile = instaloader.Profile.from_username(loader.context, target_username)
        return {
            "probe": "ok",
            "target": target_username,
            "followers": int(profile.followers or 0),
            "following": int(profile.followees or 0),
            "posts": int(profile.mediacount or 0),
            "is_verified": bool(profile.is_verified),
        }
    except Exception as exc:
        return {
            "probe": "failed",
            "target": target_username,
            "detail": str(exc),
        }


def main() -> None:
    target = os.getenv("INSTAGRAM_AUTH_PROBE_USER", "instagram")
    summary = _build_summary()
    probe = _probe_profile(target)

    print(json.dumps({"auth": summary, "probe": probe}, indent=2))

    if summary.get("status") != "ok":
        raise SystemExit(1)


if __name__ == "__main__":
    main()
