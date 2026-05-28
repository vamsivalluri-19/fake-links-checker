import os
import random
import re
import time
from datetime import datetime, timezone
from urllib.error import URLError
from urllib.request import Request, urlopen
from pathlib import Path
from typing import Any, Dict, Optional

from fastapi import FastAPI, HTTPException
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent
load_dotenv(BASE_DIR / ".env", override=True)

app = FastAPI(title="ScamChecker Scraper Service", version="1.0.0")

INSTAGRAM_USERNAME = os.getenv("INSTAGRAM_USERNAME") or os.getenv("IG_USERNAME")
INSTAGRAM_PASSWORD = os.getenv("INSTAGRAM_PASSWORD") or os.getenv("IG_PASSWORD")
INSTAGRAM_SESSIONID = (os.getenv("INSTAGRAM_SESSIONID") or "").strip()
INSTAGRAM_CSRFTOKEN = (os.getenv("INSTAGRAM_CSRFTOKEN") or "").strip()
INSTAGRAM_EXTRA_COOKIES = {
    "datr": (os.getenv("INSTAGRAM_DATR") or "").strip(),
    "dpr": (os.getenv("INSTAGRAM_DPR") or "").strip(),
    "ds_user_id": (os.getenv("INSTAGRAM_DS_USER_ID") or "").strip(),
    "ig_did": (os.getenv("INSTAGRAM_IG_DID") or "").strip(),
    "ig_nrcb": (os.getenv("INSTAGRAM_IG_NRCB") or "").strip(),
    "mid": (os.getenv("INSTAGRAM_MID") or "").strip(),
    "ps_l": (os.getenv("INSTAGRAM_PS_L") or "").strip(),
    "ps_n": (os.getenv("INSTAGRAM_PS_N") or "").strip(),
    "rur": (os.getenv("INSTAGRAM_RUR") or "").strip(),
    "wd": (os.getenv("INSTAGRAM_WD") or "").strip(),
}
INSTAGRAM_MIN_INTERVAL_SECONDS = float(os.getenv("INSTAGRAM_MIN_INTERVAL_SECONDS", "4.0"))
INSTAGRAM_RETRY_ATTEMPTS = int(os.getenv("INSTAGRAM_RETRY_ATTEMPTS", "3"))
INSTAGRAM_POST_SAMPLE_LIMIT = int(os.getenv("INSTAGRAM_POST_SAMPLE_LIMIT", "5"))
INSTAGRAM_AGE_SCAN_POST_LIMIT = int(os.getenv("INSTAGRAM_AGE_SCAN_POST_LIMIT", "5"))


def _instagram_cookie_header() -> str:
    pairs = []

    if INSTAGRAM_SESSIONID:
        pairs.append(f"sessionid={INSTAGRAM_SESSIONID}")
    if INSTAGRAM_CSRFTOKEN:
        pairs.append(f"csrftoken={INSTAGRAM_CSRFTOKEN}")

    for cookie_name, cookie_value in INSTAGRAM_EXTRA_COOKIES.items():
        if cookie_value:
            pairs.append(f"{cookie_name}={cookie_value}")

    return "; ".join(pairs)


def _normalize_instagram_username(raw: Optional[str]) -> str:
    # Accept values like "@user" and accidental spaces from copy/paste.
    username = (raw or "").strip().lstrip("@")
    username = username.replace(" ", "")
    return username


INSTAGRAM_USERNAME = _normalize_instagram_username(INSTAGRAM_USERNAME)

_instaloader = None
_instaloader_login_attempted = False
_last_instagram_request_ts = 0.0
_login_status = "not_attempted"
_last_login_error = ""


def _session_file(username: str) -> str:
    return str(BASE_DIR / f"{username}.session")


def _rate_limit_instagram() -> None:
    global _last_instagram_request_ts

    now = time.time()
    delta = now - _last_instagram_request_ts
    if delta < INSTAGRAM_MIN_INTERVAL_SECONDS:
        time.sleep(INSTAGRAM_MIN_INTERVAL_SECONDS - delta)

    # Additional jitter reduces repeated deterministic request patterns.
    time.sleep(random.uniform(0.8, 1.8))
    _last_instagram_request_ts = time.time()


def _is_rate_limited_error(exc: Exception) -> bool:
    msg = str(exc).lower()
    return "429" in msg or "too many requests" in msg or "rate" in msg


def _sanitize_login_error(exc: Exception) -> str:
        raw = str(exc)
        lowered = raw.lower()

        if "checkpoint required" in lowered or "/challenge/" in lowered:
            return (
                "Instagram checkpoint required. The challenge page usually will not open as a "
                "standalone link. Open Instagram in the app or a normal browser session that is "
                "already signed into this account, complete the verification there, then retry."
            )

        if "2fa" in lowered or "two-factor" in lowered:
            return "Instagram 2FA required. Complete 2FA in browser/app, then retry."

        return raw


def _apply_instagram_cookies(loader) -> None:
    if INSTAGRAM_SESSIONID:
        loader.context._session.cookies.set(
            "sessionid",
            INSTAGRAM_SESSIONID,
            domain=".instagram.com",
        )

    if INSTAGRAM_CSRFTOKEN:
        loader.context._session.cookies.set(
            "csrftoken",
            INSTAGRAM_CSRFTOKEN,
            domain=".instagram.com",
        )

    for cookie_name, cookie_value in INSTAGRAM_EXTRA_COOKIES.items():
        if cookie_value:
            loader.context._session.cookies.set(
                cookie_name,
                cookie_value,
                domain=".instagram.com",
            )


def _get_instaloader():
    global _instaloader, _instaloader_login_attempted, _login_status, _last_login_error

    if _instaloader is None:
        try:
            import instaloader

            class _FastFailRateController(instaloader.RateController):
                def handle_429(self, *args, **kwargs):
                    raise instaloader.exceptions.TooManyRequestsException(
                        "Instagram rate-limited this IP/session. Retry later or use authenticated session."
                    )

            _instaloader = instaloader.Instaloader(
                download_pictures=False,
                download_videos=False,
                download_comments=False,
                save_metadata=False,
                quiet=True,
                max_connection_attempts=1,
                request_timeout=12,
                rate_controller=lambda ctx: _FastFailRateController(ctx),
            )
        except Exception as exc:
            raise HTTPException(status_code=500, detail=f"instaloader init failed: {exc}") from exc

    if not _instaloader_login_attempted:
        _instaloader_login_attempted = True
        if INSTAGRAM_USERNAME and INSTAGRAM_PASSWORD:
            try:
                _instaloader.load_session_from_file(
                    INSTAGRAM_USERNAME,
                    filename=_session_file(INSTAGRAM_USERNAME),
                )
                _login_status = "session_loaded"
                _last_login_error = ""
            except Exception:
                if INSTAGRAM_SESSIONID:
                    try:
                        _apply_instagram_cookies(_instaloader)

                        logged_user = _instaloader.test_login()
                        if logged_user:
                            try:
                                _instaloader.save_session_to_file(filename=_session_file(INSTAGRAM_USERNAME))
                            except Exception:
                                pass
                            _login_status = "sessionid_login"
                            _last_login_error = ""
                            return _instaloader
                    except Exception as cookie_exc:
                        _last_login_error = f"sessionid login failed: {_sanitize_login_error(cookie_exc)}"

                try:
                    _instaloader.login(INSTAGRAM_USERNAME, INSTAGRAM_PASSWORD)
                    try:
                        _instaloader.save_session_to_file(filename=_session_file(INSTAGRAM_USERNAME))
                    except Exception:
                        pass
                    _login_status = "logged_in_and_session_saved"
                    _last_login_error = ""
                except Exception as login_exc:
                    # Keep service available even if login fails; public data may still work.
                    _login_status = "login_failed"
                    _last_login_error = f"instagram login/session failed: {_sanitize_login_error(login_exc)}"
        elif INSTAGRAM_SESSIONID:
            try:
                _apply_instagram_cookies(_instaloader)

                logged_user = _instaloader.test_login()
                if logged_user:
                    _login_status = "sessionid_login"
                    _last_login_error = ""
                else:
                    _login_status = "login_failed"
                    _last_login_error = "sessionid configured but Instagram did not accept login"
            except Exception as cookie_exc:
                _login_status = "login_failed"
                _last_login_error = f"sessionid login failed: {_sanitize_login_error(cookie_exc)}"
        else:
            _login_status = "credentials_missing"
            _last_login_error = "INSTAGRAM_USERNAME/INSTAGRAM_PASSWORD or INSTAGRAM_SESSIONID not configured"

    return _instaloader


def _safe_avg(values):
    return sum(values) / len(values) if values else 0


def _parse_compact_number(raw: str) -> int:
    value = (raw or "").strip().replace(",", "")
    if not value:
        return 0

    multiplier = 1
    suffix = value[-1].lower()
    if suffix == "k":
        multiplier = 1_000
        value = value[:-1]
    elif suffix == "m":
        multiplier = 1_000_000
        value = value[:-1]
    elif suffix == "b":
        multiplier = 1_000_000_000
        value = value[:-1]

    try:
        return int(float(value) * multiplier)
    except ValueError:
        return 0


def _fetch_instagram_profile_public_html(username: str, source_error: str = "") -> Dict[str, Any]:
    normalized_username = _normalize_instagram_username(username)
    if not normalized_username:
        raise ValueError("username is required")

    cookie_header = _instagram_cookie_header()
    base_headers = {
        "User-Agent": "Mozilla/5.0",
        "Accept-Language": "en-US,en;q=0.9",
    }
    if cookie_header:
        base_headers["Cookie"] = cookie_header

    req = Request(
        f"https://www.instagram.com/{normalized_username}/",
        headers=base_headers,
    )

    try:
        with urlopen(req, timeout=15) as resp:
            html = resp.read().decode("utf-8", errors="ignore")
    except URLError as exc:
        raise RuntimeError(f"public profile fallback failed: {exc}") from exc

    counts_match = re.search(
        r"([0-9][0-9,\.kKmMbB]*)\s+Followers,\s*([0-9][0-9,\.kKmMbB]*)\s+Following,\s*([0-9][0-9,\.kKmMbB]*)\s+Posts",
        html,
        re.IGNORECASE,
    )
    if not counts_match:
        raise RuntimeError("public profile fallback failed: could not parse Instagram counts")

    followers = _parse_compact_number(counts_match.group(1))
    following = _parse_compact_number(counts_match.group(2))
    posts = _parse_compact_number(counts_match.group(3))

    account_age_days = 0
    scanned = 0
    confidence = "low"
    account_age_source = "unavailable"

    shortcodes = []
    for code in re.findall(r'"/p/([A-Za-z0-9_-]{5,})/"', html):
        if code not in shortcodes:
            shortcodes.append(code)
        if len(shortcodes) >= 12:
            break

    post_timestamps = []
    for code in shortcodes:
        post_req = Request(
            f"https://www.instagram.com/p/{code}/",
            headers=base_headers,
        )
        try:
            with urlopen(post_req, timeout=12) as resp:
                post_html = resp.read().decode("utf-8", errors="ignore")
        except URLError:
            continue

        dt_match = re.search(r'<time[^>]*datetime="([^"]+)"', post_html, re.IGNORECASE)
        if not dt_match:
            continue

        dt_raw = dt_match.group(1).strip()
        try:
            dt = datetime.fromisoformat(dt_raw.replace("Z", "+00:00"))
            if dt.tzinfo is None:
                dt = dt.replace(tzinfo=timezone.utc)
            post_timestamps.append(int(dt.timestamp()))
        except ValueError:
            continue

    if post_timestamps:
        oldest_ts = min(post_timestamps)
        account_age_days = max(0, int((time.time() - oldest_ts) / 86400))
        scanned = len(post_timestamps)
        confidence = "medium" if scanned >= 3 else "low"
        account_age_source = "public_posts_estimate"

    return {
        "platform": "instagram",
        "username": normalized_username,
        "source_username": normalized_username,
        "followers": followers,
        "following": following,
        "posts": posts,
        "bio": "",
        "avg_likes": 0,
        "avg_comments": 0,
        "engagement_rate": 0,
        "has_profile_pic": True,
        "is_verified": False,
        "account_age_days": account_age_days,
        "account_age_source": account_age_source,
        "account_age_confidence": confidence,
        "account_age_posts_scanned": scanned,
        "note": (
            "Fetched from Instagram public profile page fallback. "
            + (f"Primary scraper error: {source_error}" if source_error else "")
        ).strip(),
    }


def _estimate_account_age_days_from_posts(profile, scan_limit: int) -> Dict[str, Any]:
    """
    Instagram does not expose exact account creation date in standard scraping APIs.
    We estimate account age using the oldest post timestamp within a bounded scan.
    """
    oldest_ts = None
    scanned = 0

    for post in profile.get_posts():
        post_date = getattr(post, "date_utc", None)
        if post_date:
            if oldest_ts is None or post_date.timestamp() < oldest_ts:
                oldest_ts = post_date.timestamp()

        scanned += 1
        if scanned >= max(1, scan_limit):
            break

    if oldest_ts is None:
        return {
            "account_age_days": 0,
            "account_age_source": "unavailable",
            "account_age_confidence": "low",
            "account_age_posts_scanned": scanned,
        }

    age_days = max(0, int((time.time() - oldest_ts) / 86400))
    confidence = "high" if scanned >= 100 else "medium" if scanned >= 30 else "low"
    return {
        "account_age_days": age_days,
        "account_age_source": "oldest_post_estimate",
        "account_age_confidence": confidence,
        "account_age_posts_scanned": scanned,
    }


def _fetch_instagram_profile(username: str) -> Dict[str, Any]:
    loader = _get_instaloader()
    import instaloader

    normalized_username = _normalize_instagram_username(username)
    if not normalized_username:
        raise ValueError("username is required")

    _rate_limit_instagram()
    profile = instaloader.Profile.from_username(loader.context, normalized_username)

    likes = []
    comments = []
    oldest_ts = None
    scanned_posts = 0
    posts_to_scan = max(1, max(INSTAGRAM_POST_SAMPLE_LIMIT, INSTAGRAM_AGE_SCAN_POST_LIMIT))

    for post in profile.get_posts():
        if len(likes) < INSTAGRAM_POST_SAMPLE_LIMIT:
            likes.append(post.likes)
            comments.append(post.comments)

        if scanned_posts < INSTAGRAM_AGE_SCAN_POST_LIMIT:
            post_date = getattr(post, "date_utc", None)
            if post_date:
                post_timestamp = post_date.timestamp()
                if oldest_ts is None or post_timestamp < oldest_ts:
                    oldest_ts = post_timestamp

        scanned_posts += 1
        if scanned_posts >= posts_to_scan:
            break

    if oldest_ts is None:
        age_meta = {
            "account_age_days": 0,
            "account_age_source": "unavailable",
            "account_age_confidence": "low",
            "account_age_posts_scanned": scanned_posts,
        }
    else:
        age_days = max(0, int((time.time() - oldest_ts) / 86400))
        confidence = "high" if scanned_posts >= 100 else "medium" if scanned_posts >= 30 else "low"
        age_meta = {
            "account_age_days": age_days,
            "account_age_source": "oldest_post_estimate",
            "account_age_confidence": confidence,
            "account_age_posts_scanned": scanned_posts,
        }

    avg_likes = int(_safe_avg(likes))
    avg_comments = int(_safe_avg(comments))
    engagement_rate = 0
    if profile.followers > 0:
        engagement_rate = round((avg_likes + avg_comments) / profile.followers, 6)

    return {
        "platform": "instagram",
        "username": profile.username,
        "source_username": profile.username,
        "followers": profile.followers,
        "following": profile.followees,
        "posts": profile.mediacount,
        "bio": profile.biography or "",
        "avg_likes": avg_likes,
        "avg_comments": avg_comments,
        "engagement_rate": engagement_rate,
        "has_profile_pic": bool(profile.profile_pic_url),
        "is_verified": bool(profile.is_verified),
        "account_age_days": age_meta["account_age_days"],
        "account_age_source": age_meta["account_age_source"],
        "account_age_confidence": age_meta["account_age_confidence"],
        "account_age_posts_scanned": age_meta["account_age_posts_scanned"],
        "note": "Fetched from Instagram scraper service.",
    }


def _fetch_instagram_with_retry(username: str) -> Dict[str, Any]:
    last_exc = None
    for attempt in range(1, INSTAGRAM_RETRY_ATTEMPTS + 1):
        try:
            return _fetch_instagram_profile(username)
        except Exception as exc:
            last_exc = exc
            if _is_rate_limited_error(exc):
                # Exponential backoff for rate-limited traffic.
                time.sleep(min(12, 2 ** (attempt - 1)))
                continue
            try:
                return _fetch_instagram_profile_public_html(username, str(exc))
            except Exception:
                raise

    if last_exc and _is_rate_limited_error(last_exc):
        return _fetch_instagram_profile_public_html(username, str(last_exc))

    raise last_exc if last_exc else RuntimeError("Instagram profile fetch failed")


@app.get("/health")
def health() -> Dict[str, str]:
    return {"status": "ok"}


@app.get("/debug/session")
def debug_session() -> Dict[str, Any]:
    # Force a login/session attempt so diagnostics reflect current credentials.
    try:
        _get_instaloader()
    except Exception as exc:
        # Keep debug endpoint available even if client init fails.
        global _last_login_error
        _last_login_error = str(exc)

    session_file_exists = False
    session_file_path = ""
    if INSTAGRAM_USERNAME:
        session_file_path = _session_file(INSTAGRAM_USERNAME)
        session_file_exists = Path(session_file_path).exists()

    return {
        "status": "ok",
        "instagram_username": INSTAGRAM_USERNAME,
        "instagram_username_configured": bool(INSTAGRAM_USERNAME),
        "instagram_password_configured": bool(INSTAGRAM_PASSWORD),
        "instagram_sessionid_configured": bool(INSTAGRAM_SESSIONID),
        "instagram_csrftoken_configured": bool(INSTAGRAM_CSRFTOKEN),
        "session_file_exists": session_file_exists,
        "session_file_path": session_file_path,
        "login_attempted": _instaloader_login_attempted,
        "login_status": _login_status,
        "last_login_error": _sanitize_login_error(Exception(_last_login_error)) if _last_login_error else "",
        "min_interval_seconds": INSTAGRAM_MIN_INTERVAL_SECONDS,
        "retry_attempts": INSTAGRAM_RETRY_ATTEMPTS,
    }


@app.get("/instagram/{username}")
def get_instagram(username: str) -> Dict[str, Any]:
    try:
        return _fetch_instagram_with_retry(_normalize_instagram_username(username))
    except Exception as exc:
        if _is_rate_limited_error(exc):
            raise HTTPException(
                status_code=429,
                detail="Instagram rate-limited this request. Use a valid session login and retry after cool-down.",
            ) from exc
        raise HTTPException(status_code=502, detail=f"Instagram fetch failed: {exc}") from exc


@app.get("/twitter/{username}")
def get_twitter(username: str) -> Dict[str, Any]:
    try:
        import snscrape.modules.twitter as sntwitter

        user: Optional[Any] = None
        for u in sntwitter.TwitterUserScraper(username).get_items():
            user = u
            break

        if user is None:
            raise HTTPException(status_code=404, detail="Twitter profile not found")

        return {
            "platform": "twitter",
            "followers": int(getattr(user, "followersCount", 0) or 0),
            "following": int(getattr(user, "friendsCount", 0) or 0),
            "posts": int(getattr(user, "statusesCount", 0) or 0),
            "bio": getattr(user, "description", "") or "",
            "avg_likes": 0,
            "has_profile_pic": True,
            "is_verified": bool(getattr(user, "verified", False)),
            "account_age_days": 0,
            "note": "Fetched from Twitter scraper service.",
        }
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Twitter fetch failed: {exc}") from exc


@app.get("/linkedin/{username}")
def get_linkedin(username: str) -> Dict[str, Any]:
    raise HTTPException(status_code=501, detail="LinkedIn scraping is not supported by this service")


@app.get("/profile/{username}")
def get_default_profile(username: str) -> Dict[str, Any]:
    # Default route lets backend try a generic endpoint first.
    return get_instagram(username)
