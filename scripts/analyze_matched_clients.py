"""
Analyze matched clients between employment_tracker and apricot_list.

- Matches the "Client" anonymized IDs in employment_tracker_anonymized.csv
  against the "Full Name" anonymized IDs in apricot_list_anonymized.csv.
- Produces per-client breakdown and aggregate summary.

2026 HHS Poverty Guidelines (48 contiguous states + DC), from ASPE:
    1 person: $15,960  (200% FPL = $31,920)
    2 people: $21,640
    3 people: $27,320
    4 people: $33,000
    + $5,680 per additional person
"""

import pandas as pd
from datetime import datetime
import re
import sys

RESULTS_DIR = "results"
TRACKER = f"{RESULTS_DIR}/employment_tracker_anonymized.csv"
APRICOT = f"{RESULTS_DIR}/apricot_list_anonymized.csv"
OUT_DETAIL = f"{RESULTS_DIR}/matched_clients_analysis.csv"
OUT_SUMMARY = f"{RESULTS_DIR}/matched_clients_summary.txt"

TODAY = datetime(2026, 7, 11)

# 2026 HHS FPL for contiguous 48 states + DC, household size 1.
FPL_100 = 15960
FPL_200 = 31920

# ---------------------------------------------------------------------------
# Load data
tracker = pd.read_csv(TRACKER, dtype=str)
apricot = pd.read_csv(APRICOT, dtype=str, keep_default_na=False, na_values=[])

# Strip whitespace from the join keys.
tracker["Client"] = tracker["Client"].str.strip()
apricot["Full Name"] = apricot["Full Name"].str.strip()

# Match on tracker.Client == apricot."Full Name"
matched = apricot.merge(
    tracker.rename(columns={"Client": "Full Name"}),
    on="Full Name",
    how="inner",
)

total_tracker = len(tracker)
matched_count = len(matched)
print(f"Tracker clients: {total_tracker}")
print(f"Matched rows in apricot: {matched_count}")

# Identify tracker IDs that did NOT match (in case duplicates exist)
tracker_ids = set(tracker["Client"])
matched_ids = set(matched["Full Name"])
unmatched_ids = tracker_ids - matched_ids
print(f"Tracker IDs with no apricot match: {len(unmatched_ids)}")
if unmatched_ids:
    print("  Unmatched IDs:", ", ".join(sorted(unmatched_ids)))

# ---------------------------------------------------------------------------
# Helper functions
def parse_dob(dob):
    """Return datetime or None for invalid/placeholder DOBs."""
    if not dob or pd.isna(dob):
        return None
    s = dob.strip()
    # Filter obviously invalid placeholder dates
    if not re.match(r"^\d{2}/\d{2}/\d{4}$", s):
        return None
    try:
        d = datetime.strptime(s, "%m/%d/%Y")
    except ValueError:
        return None
    # Anything before 1900 or in the future is not a usable DOB
    if d.year < 1900 or d > TODAY:
        return None
    return d

def age_from_dob(dob):
    d = parse_dob(dob)
    if d is None:
        return None
    years = TODAY.year - d.year - ((TODAY.month, TODAY.day) < (d.month, d.day))
    if years < 0:
        return None
    return years

def parse_income(val):
    if val is None or pd.isna(val):
        return 0.0
    if isinstance(val, (int, float)):
        return float(val)
    s = str(val).strip().replace(",", "").replace("$", "")
    if s == "":
        return 0.0
    try:
        return float(s)
    except ValueError:
        return 0.0

def is_poc(race, ethnicity):
    """Person of color = anyone not non-Hispanic white."""
    r = (race or "").strip().lower()
    e = (ethnicity or "").strip().lower()
    if r == "":
        # Unknown race -> cannot determine
        return "Unknown"
    if r == "caucasian" and ("non-hispanic" in e or e == ""):
        return "No"
    return "Yes"

def normalize_yes_no(val):
    if val is None:
        return "Unknown"
    s = str(val).strip().lower()
    if s == "yes":
        return "Yes"
    if s == "no":
        return "No"
    return "Unknown"

# ---------------------------------------------------------------------------
# Build per-client analysis rows
rows = []
for _, r in matched.iterrows():
    income_monthly = parse_income(r.get("Total Gross Monthly Income"))
    income_annual = income_monthly * 12

    # For FPL purposes we assume a household of 1 (clients are individuals;
    # the source data has no household-size field and most are single).
    below_100_fpl = "Yes" if income_annual < FPL_100 else "No"
    below_200_fpl = "Yes" if income_annual < FPL_200 else "No"

    rows.append({
        "Client ID": r["Full Name"],
        "Date of Birth": r.get("Date of Birth", ""),
        "Age": age_from_dob(r.get("Date of Birth")),
        "City": r.get("City", "").strip(),
        "State": r.get("State", "").strip(),
        "Race": r.get("Race", "").strip(),
        "Ethnicity": r.get("Ethnicity", "").strip(),
        "Person of Color": is_poc(r.get("Race", ""), r.get("Ethnicity", "")),
        "Primary Language": r.get("Primary Language", "").strip(),
        "Other Language": r.get("Other Language", "").strip(),
        "Veteran": normalize_yes_no(r.get("Are you a veteran?")),
        "Disability": normalize_yes_no(r.get("Do you have a physical disability?")),
        "Total Gross Monthly Income": income_monthly,
        "Annualized Income": income_annual,
        "Has Income (any > 0)": "Yes" if income_monthly > 0 else "No",
        "Below 100% FPL (2026)": below_100_fpl,
        "Below 200% FPL (2026)": below_200_fpl,
        "Marital Status": r.get("Marital Status", "").strip(),
    })

out = pd.DataFrame(rows)
out.to_csv(OUT_DETAIL, index=False)
print(f"\nWrote per-client detail: {OUT_DETAIL}")

# ---------------------------------------------------------------------------
# Aggregate summary
def pct(num, den):
    return f"{num} / {den} ({100.0 * num / den:.1f}%)" if den else "n/a"

lines = []
lines.append("=" * 72)
lines.append("MATCHED CLIENTS ANALYSIS - SUMMARY")
lines.append("=" * 72)
lines.append(f"Source 1: {TRACKER}")
lines.append(f"Source 2: {APRICOT}")
lines.append(f"Matched on: tracker.Client == apricot.'Full Name'")
lines.append(f"Tracker client IDs: {total_tracker}")
lines.append(f"Tracker IDs matched (unique): {len(matched_ids)}")
lines.append(f"Matched apricot rows: {matched_count}")
if unmatched_ids:
    lines.append(f"Tracker IDs NOT found in apricot ({len(unmatched_ids)}): "
                + ", ".join(sorted(unmatched_ids)))
lines.append("")
lines.append("2026 HHS Poverty Guidelines used (48 states + DC, 1-person household):")
lines.append(f"  100% FPL = ${FPL_100:,}/year")
lines.append(f"  200% FPL = ${FPL_200:,}/year")
lines.append("(Annual income estimated as 'Total Gross Monthly Income' x 12,")
lines.append(" household size assumed = 1 because the source data has no")
lines.append(" household-size field and most clients list 'Single' status.)")
lines.append("")
lines.append("-" * 72)
lines.append(f"GEOGRAPHY (city distribution, n={matched_count})")
lines.append("-" * 72)
city_counts = out["City"].value_counts(dropna=False)
for city, n in city_counts.items():
    lines.append(f"  {city if city else '(blank)'}: {n}")

lines.append("")
lines.append("-" * 72)
lines.append(f"AGE (n with valid DOB:{out['Age'].notna().sum()} "
             f"of {matched_count})")
lines.append("-" * 72)
ages = out["Age"].dropna().astype(int)
if len(ages):
    lines.append(f"  Mean age: {ages.mean():.1f} years")
    lines.append(f"  Median age: {ages.median():.1f} years")
    lines.append(f"  Min: {ages.min()} | Max: {ages.max()}")
    # Age buckets
    bands = [(0, 17, "Under 18"),
             (18, 24, "18-24"),
             (25, 34, "25-34"),
             (35, 44, "35-44"),
             (45, 54, "45-54"),
             (55, 61, "55-61"),
             (62, 74, "62-74"),
             (75, 200, "75+")]
    lines.append("  Age buckets:")
    for lo, hi, label in bands:
        n = int(((ages >= lo) & (ages <= hi)).sum())
        lines.append(f"    {label}: {n}")
    n_invalid = matched_count - len(ages)
    lines.append(f"  Unknown/invalid DOB: {n_invalid}")
else:
    lines.append("  No valid dates of birth available.")

lines.append("")
lines.append("-" * 72)
lines.append("GENDER")
lines.append("-" * 72)
lines.append("  NOT AVAILABLE in this dataset. The apricot CSV has no Gender field.")
lines.append("  The Full Name column has already been anonymized to hashed IDs,")
lines.append("  so gender cannot be inferred from names either. Consider asking")
lines.append("  the apricot data provider to include Gender in the export.")

lines.append("")
lines.append("-" * 72)
lines.append(f"PEOPLE OF COLOR (n={matched_count})")
lines.append("-" * 72)
poc_counts = out["Person of Color"].value_counts(dropna=False)
for k, n in poc_counts.items():
    lines.append(f"  {k}: {pct(n, matched_count)}")
lines.append("  Race breakdown:")
for race, n in out["Race"].apply(lambda x: x if x else "(blank)").value_counts().items():
    lines.append(f"    {race}: {n}")
lines.append("  Ethnicity breakdown:")
for eth, n in out["Ethnicity"].apply(lambda x: x if x else "(blank)").value_counts().items():
    lines.append(f"    {eth}: {n}")
poc_yes = int((out["Person of Color"] == "Yes").sum())
poc_no = int((out["Person of Color"] == "No").sum())
poc_unk = int((out["Person of Color"] == "Unknown").sum())
lines.append(f"  => Identified as POC: {pct(poc_yes, matched_count)}")
lines.append(f"  => Identified as not POC (non-Hispanic white): {pct(poc_no, matched_count)}")
lines.append(f"  => Unknown (race not specified): {pct(poc_unk, matched_count)}")

lines.append("")
lines.append("-" * 72)
lines.append(f"LANGUAGE (Primary Language)")
lines.append("-" * 72)
lang_counts = out["Primary Language"].apply(lambda x: x if x else "(blank)").value_counts()
for lang, n in lang_counts.items():
    lines.append(f"  {lang}: {pct(n, matched_count)}")
has_spanish = out["Primary Language"].str.lower().eq("spanish") | \
              out["Other Language"].str.lower().eq("spanish")
lines.append(f"  Spanish as primary OR other language: {int(has_spanish.sum())}")

lines.append("")
lines.append("-" * 72)
lines.append(f"VETERAN (n={matched_count})")
lines.append("-" * 72)
for k, n in out["Veteran"].value_counts(dropna=False).items():
    lines.append(f"  {k}: {pct(n, matched_count)}")

lines.append("")
lines.append("-" * 72)
lines.append(f"DISABILITY (n={matched_count})")
lines.append("-" * 72)
for k, n in out["Disability"].value_counts(dropna=False).items():
    lines.append(f"  {k}: {pct(n, matched_count)}")

lines.append("")
lines.append("-" * 72)
lines.append(f"INCOME (n={matched_count})")
lines.append("-" * 72)
for k, n in out["Has Income (any > 0)"].value_counts(dropna=False).items():
    lines.append(f"  {k}: {pct(n, matched_count)}")
nonzero = out.loc[out["Total Gross Monthly Income"] > 0, "Total Gross Monthly Income"]
if len(nonzero):
    lines.append(f"  Among those with income (n={len(nonzero)}):")
    lines.append(f"    Mean monthly: ${nonzero.mean():,.2f}")
    lines.append(f"    Median monthly: ${nonzero.median():,.2f}")
    lines.append(f"    Min: ${nonzero.min():,.2f} | Max: ${nonzero.max():,.2f}")
    lines.append(f"    Mean annual: ${nonzero.mean()*12:,.2f}")

lines.append("")
lines.append("-" * 72)
lines.append(f"FEDERAL POVERTY LEVEL COMPARED (2026, household of 1)")
lines.append("-" * 72)
n_100 = int((out["Below 100% FPL (2026)"] == "Yes").sum())
n_200 = int((out["Below 200% FPL (2026)"] == "Yes").sum())
lines.append(f"  Below 100% FPL (annual income < ${FPL_100:,}): "
             f"{pct(n_100, matched_count)}")
lines.append(f"  Below 200% FPL (annual income < ${FPL_200:,}): "
             f"{pct(n_200, matched_count)}")
lines.append(f"  Above 200% FPL: {pct(matched_count - n_200, matched_count)}")
zero_inc = int((out["Total Gross Monthly Income"] == 0).sum())
lines.append(f"  Reported $0 income: {pct(zero_inc, matched_count)} "
             "(these are counted as below both 100% and 200% FPL)")

summary = "\n".join(lines)
print("\n" + summary)

with open(OUT_SUMMARY, "w") as f:
    f.write(summary + "\n")
print(f"\nWrote summary: {OUT_SUMMARY}")