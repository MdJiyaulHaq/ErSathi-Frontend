"use client";

import { useState } from "react";
import {
  ApiError,
  firstError,
  StudentProfile,
  updateMyProfile,
} from "@/lib/api";
import { cn } from "@/lib/cn";
import { INPUT } from "@/lib/styles";
import { Select, SelectOption } from "@/components/select";
import {
  CollapsibleEditor,
  FieldRow,
  FormActions,
  Note,
  SummaryList,
} from "@/components/form-bits";

/** Calling codes in the phone picker — Nepal first, then alphabetical.
 *  ISO codes over flag emoji (flags render as ?? on some platforms).
 *  Typing a leading + in the field bypasses the picker for any
 *  unlisted country (the API normalizes to E.164 either way). */
const COUNTRY_CODES = [
  { dial: "+977", iso: "NP" },
  { dial: "+61", iso: "AU" },
  { dial: "+880", iso: "BD" },
  { dial: "+973", iso: "BH" },
  { dial: "+975", iso: "BT" },
  { dial: "+55", iso: "BR" },
  { dial: "+1", iso: "US/CA" },
  { dial: "+86", iso: "CN" },
  { dial: "+20", iso: "EG" },
  { dial: "+33", iso: "FR" },
  { dial: "+49", iso: "DE" },
  { dial: "+852", iso: "HK" },
  { dial: "+91", iso: "IN" },
  { dial: "+62", iso: "ID" },
  { dial: "+353", iso: "IE" },
  { dial: "+972", iso: "IL" },
  { dial: "+39", iso: "IT" },
  { dial: "+81", iso: "JP" },
  { dial: "+254", iso: "KE" },
  { dial: "+965", iso: "KW" },
  { dial: "+60", iso: "MY" },
  { dial: "+960", iso: "MV" },
  { dial: "+52", iso: "MX" },
  { dial: "+95", iso: "MM" },
  { dial: "+31", iso: "NL" },
  { dial: "+64", iso: "NZ" },
  { dial: "+234", iso: "NG" },
  { dial: "+968", iso: "OM" },
  { dial: "+92", iso: "PK" },
  { dial: "+63", iso: "PH" },
  { dial: "+974", iso: "QA" },
  { dial: "+7", iso: "RU" },
  { dial: "+966", iso: "SA" },
  { dial: "+65", iso: "SG" },
  { dial: "+27", iso: "ZA" },
  { dial: "+82", iso: "KR" },
  { dial: "+34", iso: "ES" },
  { dial: "+94", iso: "LK" },
  { dial: "+41", iso: "CH" },
  { dial: "+886", iso: "TW" },
  { dial: "+66", iso: "TH" },
  { dial: "+90", iso: "TR" },
  { dial: "+971", iso: "AE" },
  { dial: "+380", iso: "UA" },
  { dial: "+44", iso: "GB" },
  { dial: "+84", iso: "VN" },
] as const;

const COUNTRY_OPTIONS: SelectOption<string>[] = COUNTRY_CODES.map((c) => ({
  value: c.iso,
  label: `${c.iso} ${c.dial}`,
  searchText: `${c.iso} ${c.dial}`,
}));

const PROFILE_FIELDS = [
  "first_name",
  "last_name",
  "university",
  "phone",
  "date_of_birth",
  "bio",
] as const;

type ProfileField = (typeof PROFILE_FIELDS)[number];
type ProfileFieldErrors = Partial<Record<ProfileField, string>>;

function getProfileFieldErrors(error: unknown): ProfileFieldErrors {
  if (
    !(error instanceof ApiError) ||
    !error.body ||
    typeof error.body !== "object" ||
    Array.isArray(error.body)
  ) {
    return {};
  }

  const body = error.body as Record<string, unknown>;
  const fieldErrors: ProfileFieldErrors = {};
  for (const field of PROFILE_FIELDS) {
    const value = body[field];
    const message = Array.isArray(value)
      ? value.find((item): item is string => typeof item === "string")
      : value;
    if (typeof message === "string") fieldErrors[field] = message;
  }
  return fieldErrors;
}

/** Compact country calling-code picker over the shared Select —
 *  search appears automatically (30+ options). */
function CountrySelect({
  value,
  onChange,
}: {
  value: string;
  onChange: (iso: string) => void;
}) {
  return (
    <Select
      containerClassName="shrink-0"
      className="w-28 pl-3 pr-2 text-[14px]"
      menuClassName="w-44"
      ariaLabel="Country calling code"
      options={COUNTRY_OPTIONS}
      value={value}
      onChange={onChange}
    />
  );
}

/** Editable profile fields — the required identity four plus the
 *  optional bio and date of birth. Self-contained: saves via
 *  updateMyProfile, reports back through onSaved. Single source of
 *  truth for profile editing — Settings → Account.
 *
 *  collapsible: settings renders a read-only summary behind an
 *  "Edit Profile" toggle; the submit reads "Update Profile" and a
 *  successful save folds back to the summary. /profile shows the
 *  same summary via SummaryList, read-only.
 *
 *  Split in two: ProfileForm owns save+note+editing state; Fields
 *  remounts (via key) when saved values change, so inputs lazy-init
 *  from the profile instead of syncing in an effect. */
export function ProfileForm({
  profile,
  onSaved,
  collapsible = false,
}: {
  profile: StudentProfile | null;
  onSaved?: (p: StudentProfile) => void;
  collapsible?: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(
    null
  );
  const [fieldErrors, setFieldErrors] = useState<ProfileFieldErrors>({});

  function clearFieldError(field: ProfileField) {
    setFieldErrors((current) => {
      if (!current[field]) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
  }

  async function save(fields: {
    firstName: string;
    lastName: string;
    university: string;
    phoneLocal: string;
    countryIso: string;
    dateOfBirth: string;
    bio: string;
  }) {
    setSaving(true);
    setNote(null);
    setFieldErrors({});
    try {
      const updated = await updateMyProfile({
        first_name: fields.firstName.trim(),
        last_name: fields.lastName.trim(),
        university: fields.university.trim(),
        // Leading + = full E.164 typed by hand (unlisted country);
        // otherwise compose picker code + local digits.
        phone: fields.phoneLocal.trim()
          ? fields.phoneLocal.trim().startsWith("+")
            ? fields.phoneLocal.trim()
            : (COUNTRY_CODES.find((c) => c.iso === fields.countryIso)
                ?.dial ?? "+977") + fields.phoneLocal.replace(/\D/g, "")
          : "",
        // Blank -> null so the API clears the date; plain strings pass.
        date_of_birth: fields.dateOfBirth || null,
        bio: fields.bio.trim(),
      });
      onSaved?.(updated);
      setNote({ ok: true, text: "Profile saved." });
      // Collapsible mode folds back to the summary on success.
      if (collapsible) setEditing(false);
    } catch (error: unknown) {
      const errors = getProfileFieldErrors(error);
      if (Object.keys(errors).length > 0) {
        setFieldErrors(errors);
      } else {
        setNote({
          ok: false,
          text:
            error instanceof ApiError
              ? firstError(
                  error.body,
                  "Could not save your profile. Check your details and try again."
                )
              : "Could not save your profile. Check your connection and try again.",
        });
      }
    } finally {
      setSaving(false);
    }
  }

  // Any change to saved values remounts the inputs with fresh
  // defaults — covers the async first load and post-save refresh.
  const fieldsKey = profile
    ? [
        profile.first_name,
        profile.last_name,
        profile.university,
        profile.phone,
        profile.date_of_birth,
        profile.bio,
      ].join("|")
    : "no-profile";

  // Non-collapsible (incomplete profiles) — always-open form;
  // note still lives above it.
  if (!collapsible) {
    return (
      <div>
        {note && (
          <div className="mb-3">
            <Note ok={note.ok} text={note.text} />
          </div>
        )}
        <Fields
          key={fieldsKey}
          profile={profile}
          saving={saving}
          fieldErrors={fieldErrors}
          onFieldChange={clearFieldError}
          submitLabel="Save profile"
          onSubmit={save}
        />
      </div>
    );
  }

  return (
    <CollapsibleEditor
      editing={editing}
      onEdit={() => {
        setNote(null);
        setFieldErrors({});
        setEditing(true);
      }}
      editLabel="Edit Profile"
      note={note}
      summary={
        <SummaryList
          rows={[
            { label: "First name", value: profile?.first_name },
            { label: "Last name", value: profile?.last_name },
            { label: "University", value: profile?.university },
            { label: "Phone", value: profile?.phone },
            { label: "Date of birth", value: profile?.date_of_birth },
            { label: "Bio", value: profile?.bio, wide: true },
          ]}
        />
      }
    >
      <Fields
        key={fieldsKey}
        profile={profile}
        saving={saving}
        fieldErrors={fieldErrors}
        onFieldChange={clearFieldError}
        submitLabel="Update Profile"
        onCancel={() => {
          setEditing(false);
          setFieldErrors({});
          setNote(null);
        }}
        onSubmit={save}
      />
    </CollapsibleEditor>
  );
}

function Fields({
  profile,
  saving,
  fieldErrors,
  onFieldChange,
  submitLabel,
  onCancel,
  onSubmit,
}: {
  profile: StudentProfile | null;
  saving: boolean;
  fieldErrors: ProfileFieldErrors;
  onFieldChange: (field: ProfileField) => void;
  submitLabel: string;
  onCancel?: () => void;
  onSubmit: (fields: {
    firstName: string;
    lastName: string;
    university: string;
    phoneLocal: string;
    countryIso: string;
    dateOfBirth: string;
    bio: string;
  }) => void;
}) {
  // Lazy init — the outer key guarantees this mounts with the
  // current saved values, so no post-load sync is needed.
  const [firstName, setFirstName] = useState(profile?.first_name ?? "");
  const [lastName, setLastName] = useState(profile?.last_name ?? "");
  const [university, setUniversity] = useState(profile?.university ?? "");
  const [dateOfBirth, setDateOfBirth] = useState(
    profile?.date_of_birth ?? ""
  );
  const [bio, setBio] = useState(profile?.bio ?? "");
  const [phoneLocal, setPhoneLocal] = useState(() => {
    // Stored E.164 -> local digits with the calling code split off.
    const raw = profile?.phone ?? "";
    const cc = COUNTRY_CODES.find((c) => raw.startsWith(c.dial));
    return cc ? raw.slice(cc.dial.length) : raw;
  });
  const [countryIso, setCountryIso] = useState<string>(() => {
    const raw = profile?.phone ?? "";
    return COUNTRY_CODES.find((c) => raw.startsWith(c.dial))?.iso ?? "NP";
  });

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit({
          firstName,
          lastName,
          university,
          phoneLocal,
          countryIso,
          dateOfBirth,
          bio,
        });
      }}
      className="grid gap-3 sm:grid-cols-2"
    >
      <div>
        <FieldRow label="First name">
          <input
            required
            value={firstName}
            onChange={(e) => {
              setFirstName(e.target.value);
              onFieldChange("first_name");
            }}
            aria-invalid={Boolean(fieldErrors.first_name)}
            aria-describedby={
              fieldErrors.first_name ? "profile-first-name-error" : undefined
            }
            className={cn(INPUT, fieldErrors.first_name && "border-danger")}
            placeholder="Aarav"
          />
        </FieldRow>
        {fieldErrors.first_name && (
          <p
            id="profile-first-name-error"
            role="alert"
            className="mt-1 text-[12px] text-danger"
          >
            {fieldErrors.first_name}
          </p>
        )}
      </div>
      <div>
        <FieldRow label="Last name">
          <input
            required
            value={lastName}
            onChange={(e) => {
              setLastName(e.target.value);
              onFieldChange("last_name");
            }}
            aria-invalid={Boolean(fieldErrors.last_name)}
            aria-describedby={
              fieldErrors.last_name ? "profile-last-name-error" : undefined
            }
            className={cn(INPUT, fieldErrors.last_name && "border-danger")}
            placeholder="Sharma"
          />
        </FieldRow>
        {fieldErrors.last_name && (
          <p
            id="profile-last-name-error"
            role="alert"
            className="mt-1 text-[12px] text-danger"
          >
            {fieldErrors.last_name}
          </p>
        )}
      </div>
      <div>
        <FieldRow label="University">
          <input
            required
            value={university}
            onChange={(e) => {
              setUniversity(e.target.value);
              onFieldChange("university");
            }}
            aria-invalid={Boolean(fieldErrors.university)}
            aria-describedby={
              fieldErrors.university ? "profile-university-error" : undefined
            }
            className={cn(INPUT, fieldErrors.university && "border-danger")}
            placeholder="IOE Pulchowk"
          />
        </FieldRow>
        {fieldErrors.university && (
          <p
            id="profile-university-error"
            role="alert"
            className="mt-1 text-[12px] text-danger"
          >
            {fieldErrors.university}
          </p>
        )}
      </div>
      <div>
        <FieldRow label="Phone">
          <div className="flex gap-2">
            <CountrySelect
              value={countryIso}
              onChange={(iso) => {
                setCountryIso(iso);
                onFieldChange("phone");
              }}
            />
            <input
              required
              type="tel"
              value={phoneLocal}
              onChange={(e) => {
                // Digits only — a leading + is kept as the escape
                // hatch for unlisted countries.
                setPhoneLocal(
                  e.target.value.replace(/[^\d+]/g, "").replace(/(?!^)\+/g, "")
                );
                onFieldChange("phone");
              }}
              inputMode="tel"
              aria-invalid={Boolean(fieldErrors.phone)}
              aria-describedby={
                fieldErrors.phone ? "profile-phone-error" : undefined
              }
              className={cn(INPUT, fieldErrors.phone && "border-danger")}
              placeholder="98XXXXXXXX"
            />
          </div>
        </FieldRow>
        {fieldErrors.phone && (
          <p
            id="profile-phone-error"
            role="alert"
            className="mt-1 text-[12px] text-danger"
          >
            {fieldErrors.phone}
          </p>
        )}
      </div>
      <div>
        <FieldRow label="Date of birth">
          <input
            type="date"
            value={dateOfBirth}
            onChange={(e) => {
              setDateOfBirth(e.target.value);
              onFieldChange("date_of_birth");
            }}
            aria-invalid={Boolean(fieldErrors.date_of_birth)}
            aria-describedby={
              fieldErrors.date_of_birth
                ? "profile-date-of-birth-error"
                : undefined
            }
            className={cn(INPUT, fieldErrors.date_of_birth && "border-danger")}
          />
        </FieldRow>
        {fieldErrors.date_of_birth && (
          <p
            id="profile-date-of-birth-error"
            role="alert"
            className="mt-1 text-[12px] text-danger"
          >
            {fieldErrors.date_of_birth}
          </p>
        )}
      </div>
      <div className="sm:col-span-2">
        <FieldRow label="Bio">
          <textarea
            value={bio}
            onChange={(e) => {
              setBio(e.target.value);
              onFieldChange("bio");
            }}
            rows={3}
            aria-invalid={Boolean(fieldErrors.bio)}
            aria-describedby={fieldErrors.bio ? "profile-bio-error" : undefined}
            className={cn(INPUT, "h-auto min-h-20 resize-y py-2.5")}
            placeholder="A line or two about you"
          />
        </FieldRow>
        {fieldErrors.bio && (
          <p
            id="profile-bio-error"
            role="alert"
            className="mt-1 text-[12px] text-danger"
          >
            {fieldErrors.bio}
          </p>
        )}
      </div>
      <FormActions
        submitLabel={profile ? submitLabel : "Pick a stream first to enable"}
        busy={saving}
        disabled={!profile}
        onCancel={onCancel}
        className="sm:col-span-2"
      />
    </form>
  );
}
