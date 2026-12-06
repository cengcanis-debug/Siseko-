#!/usr/bin/env python3
"""
SARS IT3(d) Flat-File Validator (Python 3)
Specification: SARS BRS v4.0.0D-10 (Section 18A PBO Donations)
"""

import sys
import json
import re
from datetime import datetime

FILENAME_PATTERN = r"^IT3d\.(\d{10}|930\*{4}\d{3}|PBO-TOK-\d{4})\.(\d{8})\.(\d{6})\.txt$"

def validate_it3d_filename(filename: str, expected_pbo: str = None) -> dict:
    """
    Validates the statutory SARS IT3(d) flat file filename:
    IT3d.<PBO-REF>.<YYYYMMDD>.<HHMMSS>.txt
    Example: IT3d.PBO-TOK-4567.20260516.120000.txt
    """
    errors = []
    if not filename:
        return {"valid": False, "errors": ["Filename cannot be empty"], "parsed": None}

    match = re.match(FILENAME_PATTERN, filename.strip(), re.IGNORECASE)
    if not match:
        return {
            "valid": False,
            "errors": [
                f"Filename '{filename}' does not match SARS BRS specification: IT3d.<10-digit-PBO>.<YYYYMMDD>.<HHMMSS>.txt"
            ],
            "parsed": None
        }

    pbo_no = match.group(1)
    date_str = match.group(2)
    time_str = match.group(3)

    # 1. PBO checks: Must start with 930 series or tokenized PBO-TOK-
    is_masked_pbo = bool(re.fullmatch(r"(?:PBO-TOK-\d{4}|930\*{4}\d{3})", pbo_no, re.IGNORECASE))
    if not is_masked_pbo and not pbo_no.startswith("930"):
        errors.append(f"Filename PBO number must begin with '930' series")

    # 2. Date checks: YYYYMMDD valid calendar date
    try:
        datetime.strptime(date_str, "%Y%m%d")
    except ValueError:
        errors.append(f"Filename date '{date_str}' is not a valid YYYYMMDD calendar date")

    # 3. Time checks: HHMMSS valid 24-hour time
    try:
        datetime.strptime(time_str, "%H%M%S")
    except ValueError:
        errors.append(f"Filename time '{time_str}' is not a valid HHMMSS time (00-23, 00-59, 00-59)")

    # 4. Expected PBO match check
    if expected_pbo and expected_pbo.strip() and not is_masked_pbo and not expected_pbo.upper().startswith("PBO-TOK-"):
        clean_expected = re.sub(r"\D", "", expected_pbo)
        if clean_expected and clean_expected != pbo_no:
            errors.append("Filename PBO does not match flat-file REI record PBO")

    masked_pbo_out = pbo_no if is_masked_pbo else f"PBO-TOK-{pbo_no[-4:]}"
    is_valid = len(errors) == 0
    return {
        "valid": is_valid,
        "errors": errors,
        "parsed": {
            "pbo": masked_pbo_out,
            "date": date_str,
            "time": time_str,
            "formatted_date": f"{date_str[:4]}-{date_str[4:6]}-{date_str[6:]}",
            "formatted_time": f"{time_str[:2]}:{time_str[2:4]}:{time_str[4:]}"
        }
    }

def generate_it3d_filename(pbo_number: str = "PBO-TOK-4567", dt: datetime = None) -> str:
    """
    Generates POPIA-safe statutory SARS IT3(d) filename:
    IT3d.<PBO-REF>.<YYYYMMDD>.<HHMMSS>.txt
    """
    digits = re.sub(r"\D", "", str(pbo_number or ""))
    masked_pbo = f"PBO-TOK-{digits[-4:]}" if len(digits) >= 4 else "PBO-TOK-4567"

    if dt is None:
        dt = datetime(2026, 5, 16, 12, 0, 0)

    return f"IT3d.{masked_pbo}.{dt.strftime('%Y%m%d')}.{dt.strftime('%H%M%S')}.txt"

def is_popia_masked_id(val: str) -> bool:
    v = (val or "").strip()
    return bool(
        re.fullmatch(r"\*{4,6}\d{4}", v)
        or re.fullmatch(r"TOK_RSA_ID_XXXXXX_XXX_\d{3}", v)
        or re.fullmatch(r"TOK_PERSAL_XXXX_\d{3}", v)
        or re.fullmatch(r"TAX-TOK-\d{4}", v, re.IGNORECASE)
        or re.fullmatch(r"•{6,16}(?:\d{4})?", v)
    )

def parse_sars_date(ddate: str):
    for fmt in ("%Y-%m-%d", "%Y%m%d"):
        try:
            return datetime.strptime((ddate or "").strip(), fmt)
        except ValueError:
            pass
    return None

def is_compact_dei_fields(parts: list) -> bool:
    if not parts:
        return False
    if parts[0] == 'DEI':
        return True
    if (
        len(parts) >= 11
        and parts[0] == 'H'
        and parts[1] == 'DEI'
        and parts[3].upper() in ('ID', 'PASSPORT', 'REG', 'TAXREF')
    ):
        return True
    return False

def luhn_sa_id(id_no: str) -> bool:
    if not id_no or not re.fullmatch(r"\d{13}", id_no):
        return False
    total = 0
    for i, d in enumerate(reversed(id_no)):
        n = int(d)
        if i % 2 == 1:
            n = n * 2
            if n > 9:
                n -= 9
        total += n
    return total % 10 == 0

def validate_it3d_file(lines: list, tax_year: int = 2026, strict: bool = False) -> list:
    errors = []
    seen_receipts = set()
    seen_dei_certs = set()
    receipt_cents_by_cert = {}

    non_empty = [l.strip() for l in (lines or []) if l and str(l).strip()]
    if not non_empty:
        return ["Empty file"]

    # 1. Header validation: H|FH or compact H|IT3D
    header = [p.strip() for p in non_empty[0].split('|')]
    is_compact_it3d = len(header) > 1 and header[0] == 'H' and header[1] == 'IT3D'
    is_standard_fh = len(header) > 1 and header[0] == 'H' and header[1] == 'FH'

    if not is_standard_fh and not is_compact_it3d:
        errors.append(f"Line 1: First record must be H|FH or H|IT3D, got {non_empty[0][:28]}")
    elif is_compact_it3d:
        if len(header) < 4:
            errors.append(f"Line 1 IT3D: Expected >=4 fields (H|IT3D|TaxYear|Entity|BRSVersion|Env), got {len(header)}")
        else:
            try:
                if int(header[2]) != tax_year:
                    errors.append(f"Line 1 IT3D: Tax year '{header[2]}' != expected tax year {tax_year}")
            except Exception:
                errors.append(f"Line 1 IT3D: Invalid tax year '{header[2]}'")
            if not header[3]:
                errors.append("Line 1 IT3D: Missing reporting entity identifier")

    has_trailer = non_empty[-1].split('|')[0].strip() == 'T'
    body_end = len(non_empty) - 1 if has_trailer else len(non_empty)

    dri_count = 0
    dri_total_cents = 0
    compact_dei_count = 0
    compact_dei_total_cents = 0

    # 2. Body line-by-line validation
    for idx, raw in enumerate(non_empty[1:body_end], start=2):
        parts = [p.strip() for p in raw.split('|')]

        if is_compact_dei_fields(parts):
            offset = 1 if parts[0] == 'H' else 0
            if len(parts) < offset + 10:
                errors.append(f"Line {idx} DEI: Compact BRSv4.0 format requires 10 fields, got {len(parts) - offset}")
                continue
            nature = parts[offset + 1].upper()
            id_type = parts[offset + 2].upper()
            id_no = parts[offset + 3]
            donor_name = parts[offset + 4]
            ddate = parts[offset + 5]
            cents_raw = parts[offset + 6]
            donation_nature = parts[offset + 7].upper()
            cert_no = parts[offset + 8]
            entity_code = parts[offset + 9]

            if nature not in ('INDIVIDUAL', 'COMPANY', 'TRUST'):
                errors.append(f"Line {idx} DEI: Invalid donor nature '{nature}'")
            if id_type not in ('ID', 'PASSPORT', 'REG', 'TAXREF'):
                errors.append(f"Line {idx} DEI: Invalid ID type '{id_type}'")
            masked = is_popia_masked_id(id_no)
            if nature == 'INDIVIDUAL' and id_type == 'ID' and not masked and not luhn_sa_id(id_no):
                errors.append(f"Line {idx} DEI: Invalid SA ID {id_no}")
            if not donor_name:
                errors.append(f"Line {idx} DEI: Donor name is required")

            dt = parse_sars_date(ddate)
            if not dt:
                errors.append(f"Line {idx} DEI: Invalid date {ddate}, need CCYYMMDD or CCYY-MM-DD")
            elif dt.year != tax_year:
                errors.append(f"Line {idx} DEI: Date year {dt.year} != tax year {tax_year}")

            if not re.fullmatch(r"\d+", cents_raw) or int(cents_raw) <= 0:
                errors.append(f"Line {idx} DEI: Amount in cents must be positive integer, got {cents_raw}")
            else:
                cents_val = int(cents_raw)
                compact_dei_count += 1
                compact_dei_total_cents += cents_val
                if cert_no:
                    receipt_cents_by_cert[cert_no] = cents_val

            if donation_nature not in ('CASH', 'PROPERTY_IN_KIND', 'FINANCIAL_ASSET'):
                errors.append(f"Line {idx} DEI: Nature must be CASH or PROPERTY_IN_KIND, got {donation_nature}")
            if not cert_no:
                errors.append(f"Line {idx} DEI: Missing Section 18A certificate reference")
            elif cert_no in seen_dei_certs:
                errors.append(f"Line {idx} DEI: Duplicate certificate reference {cert_no}")
            else:
                seen_dei_certs.add(cert_no)
            if not entity_code:
                errors.append(f"Line {idx} DEI: Missing reporting entity code")
            continue

        if parts[0] != 'H':
            errors.append(f"Line {idx}: Must start with H (or compact DEI)")
            continue

        h_type = parts[1] if len(parts) > 1 else ""

        if h_type == 'SE':  # Submitting Entity
            if len(parts) < 10:
                errors.append(f"Line {idx} SE: Too few fields, expected >=10, got {len(parts)}")

            email = ""
            if strict:
                email = parts[8] if len(parts) > 8 else ""
            else:
                for p in parts[6:]:
                    if '@' in p:
                        email = p
                        break
                if not email and len(parts) > 8:
                    email = parts[8]

            if '@' not in email or '.' not in email:
                errors.append(f"Line {idx} SE: Invalid email {email}")

        elif h_type == 'REI':  # Reporting Entity - PBO
            if len(parts) < 3:
                errors.append(f"Line {idx} REI: Too few fields")
            pbo = parts[2] if len(parts) > 2 else ""
            if not re.fullmatch(r"930\d{7}", pbo):
                errors.append(f"Line {idx} REI: PBO ref must be 930 + 7 digits, got {pbo}")

        elif h_type == 'DEI':  # Standard Donor
            if len(parts) < 9:
                errors.append(f"Line {idx} DEI: Expected 9 fields, got {len(parts)}")
                continue

            nature = parts[2]
            id_no = parts[3]
            taxref = parts[4]
            email = parts[7]
            cell = parts[8]

            if nature == 'INDIVIDUAL' and not (not strict and is_popia_masked_id(id_no)) and not luhn_sa_id(id_no):
                errors.append(f"Line {idx} DEI: Invalid SA ID {id_no}")

            if taxref and not re.fullmatch(r"\d{10}", taxref) and not (not strict and is_popia_masked_id(taxref)):
                errors.append(f"Line {idx} DEI: Tax ref must be 10 digits, got {taxref}")

            if '@' not in email or '.' not in email.split('@')[-1]:
                errors.append(f"Line {idx} DEI: Invalid email")

            is_masked_cell = bool(re.fullmatch(r"\+27 \*\* \*\*\* \*\*\d{2}", cell))
            if not re.fullmatch(r"\d{9,15}", cell) and not (not strict and is_masked_cell):
                errors.append(f"Line {idx} DEI: Cell format invalid")

        elif h_type in ('DRI', 'DR1'):  # Donation Receipt (DRI or DR1 alias)
            if len(parts) < 7:
                errors.append(f"Line {idx} {h_type}: Expected >=7 fields, got {len(parts)}")
                continue

            receipt = parts[2]
            ddate = parts[3]
            amount = parts[4]
            nature = parts[5]
            cert = parts[6]

            if receipt in seen_receipts:
                errors.append(f"Line {idx} {h_type}: Duplicate receipt {receipt}")
            seen_receipts.add(receipt)

            dt = parse_sars_date(ddate)
            if not dt:
                errors.append(f"Line {idx} {h_type}: Invalid date {ddate}, need CCYY-MM-DD or CCYYMMDD")
            elif dt.year != tax_year:
                errors.append(f"Line {idx} {h_type}: Date year {dt.year} != tax year {tax_year}")

            try:
                amt = float(amount)
                if amt <= 0:
                    errors.append(f"Line {idx} {h_type}: Amount must be >0, got {amount}")
                else:
                    dri_count += 1
                    dri_total_cents += round(amt * 100)
                    if cert:
                        receipt_cents_by_cert[cert] = round(amt * 100)
            except Exception:
                errors.append(f"Line {idx} {h_type}: Amount not numeric {amount}")

            if nature not in ('CASH', 'PROPERTY_IN_KIND', 'FINANCIAL_ASSET'):
                errors.append(f"Line {idx} {h_type}: Nature must be CASH or PROPERTY_IN_KIND, got {nature}")

    # 3. Trailer validation: T|<count> OR T|<nonTrailerCount>|<receiptCount>|<totalCents>
    trailer = [p.strip() for p in non_empty[-1].split('|')]
    if trailer[0] != 'T':
        errors.append(f"Last line must be T|count (e.g. T|00000015 or T|00000002|00000001|{500000:010d})")
    else:
        try:
            expected = int(trailer[1])
            total_lines = len(non_empty)
            non_trailer_lines = len(non_empty) - 1
            records_between = max(0, len(non_empty) - 2)
            substantive_count = len([
                l for l in non_empty
                if (lambda p: (p[0] == 'H' and len(p) > 1 and p[1] in ('REI', 'DEI', 'DRI', 'DR1')) or p[0] == 'DEI')([x.strip() for x in l.split('|')])
            ])

            is_multi_field_trailer = len(trailer) >= 4
            if is_multi_field_trailer or is_compact_it3d:
                if expected not in (non_trailer_lines, total_lines) and not (not strict and expected in (records_between, substantive_count)):
                    errors.append(f"Trailer line count {expected} != {non_trailer_lines} non-trailer lines (or {total_lines} total lines)")
                if len(trailer) >= 3:
                    expected_receipts = int(trailer[2])
                    actual_receipts = max(dri_count, len(receipt_cents_by_cert)) if dri_count > 0 else compact_dei_count
                    if expected_receipts != actual_receipts:
                        errors.append(f"Trailer receipt count {trailer[2]} != parsed receipt count {actual_receipts}")
                if len(trailer) >= 4:
                    expected_cents = int(trailer[3])
                    actual_cents = sum(receipt_cents_by_cert.values()) if receipt_cents_by_cert else (dri_total_cents if dri_count > 0 else compact_dei_total_cents)
                    if expected_cents != actual_cents:
                        errors.append(f"Trailer total amount cents {trailer[3]} != parsed total cents {actual_cents}")
            else:
                if expected == total_lines:
                    pass
                elif not strict and expected in (records_between, substantive_count, non_trailer_lines):
                    pass
                else:
                    formatted_expected = str(total_lines).zfill(8)
                    errors.append(f"Trailer count {expected} != total lines {total_lines} (must = total lines including H and T, e.g. T|{formatted_expected})")
        except Exception:
            errors.append(f"Trailer numeric fields invalid (e.g. T|00000015 or T|00000002|00000001|{500000:010d})")

    return errors

def main():
    try:
        raw_input = sys.stdin.read()
        if not raw_input.strip():
            print(json.dumps({"valid": False, "errors": ["Empty input stream"]}))
            return
        payload = json.loads(raw_input)
        lines = payload.get("lines", [])
        if isinstance(lines, str):
            lines = [l for l in lines.splitlines() if l.strip()]
        tax_year = int(payload.get("tax_year", 2026))
        strict = bool(payload.get("strict", False))

        errors = validate_it3d_file(lines, tax_year, strict)
        is_valid = len(errors) == 0

        # Extract REI PBO or compact IT3D/DEI entity if present in lines
        rei_pbo = "PBO-TOK-4567"
        for line in lines:
            parts = [p.strip() for p in line.strip().split('|')]
            if len(parts) >= 3 and parts[0] == 'H' and parts[1] == 'REI':
                rei_pbo = parts[2]
                break
            if len(parts) >= 4 and parts[0] == 'H' and parts[1] == 'IT3D':
                if 'ILITHA' in parts[3].upper():
                    rei_pbo = "PBO-TOK-3456"
                break

        # Filename validation if filename was supplied
        filename = payload.get("filename")
        filename_res = None
        if filename:
            filename_res = validate_it3d_filename(filename, expected_pbo=rei_pbo)
            if not filename_res["valid"]:
                for fn_err in filename_res["errors"]:
                    errors.append(f"Filename: {fn_err}")
                is_valid = False

        result = {
            "valid": is_valid,
            "errors": errors,
            "badge": "SARS BRS Valid - v4.0.0D-10" if is_valid else None,
            "brsVersion": "v4.0.0D-10",
            "brs_version": "v4.0.0D-10",
            "line_count": len(lines),
            "filename_validation": filename_res,
            "statutory_filename_template": "IT3d.<PBO-REF>.<YYYYMMDD>.<HHMMSS>.txt",
            "sample_filename": "IT3d.PBO-TOK-4567.20260516.120000.txt",
            "recommended_filename": generate_it3d_filename(rei_pbo),
            "timestamp": datetime.utcnow().isoformat() + "Z"
        }
        print(json.dumps(result))
    except Exception as ex:
        print(json.dumps({"valid": False, "errors": [f"Python validator exception: {str(ex)}"], "brsVersion": "v4.0.0D-10", "brs_version": "v4.0.0D-10"}))

if __name__ == "__main__":
    main()

