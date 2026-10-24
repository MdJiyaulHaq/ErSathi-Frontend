"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { StudentProfile, updateMyProfile } from "@/lib/api";
import { INPUT } from "@/lib/styles";
import { Select, SelectOption } from "@/components/select";
import { FieldRow, Note } from "@/components/form-bits";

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
  { dial: "+1", iso: "CA" },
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
  { dial: "+1", iso: "US" },
  { dial: "+84", iso: "VN" },
] as const;

const COUNTRY_OPTIONS: SelectOption<string>[] = COUNTRY_CODES.map((c) => ({
  value: c.iso,
  label: `${c.iso} ${c.dial}`,
  searchText: `${c.iso} ${c.dial}`,
}));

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

/** Editable identity fields — first/last name, university, phone.
 *  Self-contained: saves via updateMyProfile, reports back through
 *  onSaved. Used by both settings/#profile and the /profile page —
 *  one source of truth for the fields the contributor gate requires.
 *
 *  Split in two: ProfileForm owns save+note state; Fields remounts
 *  (via key) when saved values change, so inputs lazy-init from the
 *  profile instead of syncing in an effect. */
export function ProfileForm({
  profile,
  onSaved,
}: {
  profile: StudentProfile | null;
  onSaved?: (p: StudentProfile) => void;
}) {
  const [saving, setSaving] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(
    null
  );

  async function save(fields: {
    firstName: string;
    lastName: string;
    university: string;
    phoneLocal: string;
    countryIso: string;
  }) {
    setSaving(true);
    setNote(null);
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
      });
      onSaved?.(updated);
      setNote({ ok: true, text: "Profile saved." });
    } catch {
      setNote({
        ok: false,
        text: "Could not save — check your details and try again.",
      });
    }
    setSaving(false);
  }

  // Any change to saved values remounts the inputs with fresh
  // defaults — covers the async first load and post-save refresh.
  const fieldsKey = profile
    ? [profile.first_name, profile.last_name, profile.university, profile.phone].join("|")
    : "no-profile";

  return (
    <Fields
      key={fieldsKey}
      profile={profile}
      saving={saving}
      note={note}
      onSubmit={save}
    />
  );
}

function Fields({
  profile,
  saving,
  note,
  onSubmit,
}: {
  profile: StudentProfile | null;
  saving: boolean;
  note: { ok: boolean; text: string } | null;
  onSubmit: (fields: {
    firstName: string;
    lastName: string;
    university: string;
    phoneLocal: string;
    countryIso: string;
  }) => void;
}) {
  // Lazy init — the outer key guarantees this mounts with the
  // current saved values, so no post-load sync is needed.
  const [firstName, setFirstName] = useState(profile?.first_name ?? "");
  const [lastName, setLastName] = useState(profile?.last_name ?? "");
  const [university, setUniversity] = useState(profile?.university ?? "");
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
        onSubmit({ firstName, lastName, university, phoneLocal, countryIso });
      }}
      className="grid gap-3 sm:grid-cols-2"
    >
      <FieldRow label="First name">
        <input
          value={firstName}
          onChange={(e) => setFirstName(e.target.value)}
          className={INPUT}
          placeholder="Aarav"
        />
      </FieldRow>
      <FieldRow label="Last name">
        <input
          value={lastName}
          onChange={(e) => setLastName(e.target.value)}
          className={INPUT}
          placeholder="Sharma"
        />
      </FieldRow>
      <FieldRow label="University">
        <input
          value={university}
          onChange={(e) => setUniversity(e.target.value)}
          className={INPUT}
          placeholder="IOE Pulchowk"
        />
      </FieldRow>
      <FieldRow label="Phone">
        <div className="flex gap-2">
          <CountrySelect value={countryIso} onChange={setCountryIso} />
          <input
            value={phoneLocal}
            onChange={(e) =>
              // Digits only — a leading + is kept as the escape
              // hatch for unlisted countries.
              setPhoneLocal(
                e.target.value.replace(/[^\d+]/g, "").replace(/(?!^)\+/g, "")
              )
            }
            inputMode="tel"
            className={INPUT}
            placeholder="98XXXXXXXX"
          />
        </div>
      </FieldRow>
      {note && (
        <div className="sm:col-span-2">
          <Note ok={note.ok} text={note.text} />
        </div>
      )}
      <div className="sm:col-span-2">
        <button
          type="submit"
          disabled={saving || !profile}
          className="inline-flex h-11 items-center gap-2 rounded-xl bg-accent px-5 text-[15px] font-semibold text-accent-text transition-colors hover:bg-accent-hover disabled:opacity-60"
        >
          {saving && <Loader2 size={16} className="animate-spin" />}
          {profile ? "Save profile" : "Pick a stream first to enable"}
        </button>
      </div>
    </form>
  );
}
