/**
 * Phone numbers entered as "country code + number" (DEC-0053).
 *
 * The person picks a country code (Cameroon, +237, by default) and types only
 * their own number. These helpers turn that into one international number,
 * e.g. +237671234567, which is what the API stores and matches.
 *
 * COUNTRY DATA is generated from libphonenumber-js 1.13.19
 * (MIT; metadata from Google's libphonenumber, Apache-2.0): calling code, the
 * national-number lengths the plan allows, the trunk prefix people often type
 * first (the "0" in 0803…), and a sample mobile number for the placeholder.
 * Country names come from the browser (Intl.DisplayNames).
 */

export interface PhoneCountry {
  /** ISO 3166-1 alpha-2 region code, e.g. CM. */
  code: string
  /** Calling code without "+", e.g. 237. */
  dial: string
  /** Allowed lengths of the national number (digits after the calling code). */
  lengths: readonly number[]
  /** Trunk prefix people may type in front of the number at home ("0", "1", "8"…), or ''. */
  trunk: string
  /** A sample mobile number, without the calling code, for the placeholder. */
  sample: string
}

type Row = readonly [string, string, readonly number[], string, string]

// prettier-ignore
const ROWS: readonly Row[] = [
  ['AC', '247', [5, 6], '', '40123'],
  ['AD', '376', [6, 8, 9], '', '312 345'],
  ['AE', '971', [5, 6, 7, 8, 9, 10, 11, 12], '0', '50 123 4567'],
  ['AF', '93', [9], '0', '70 123 4567'],
  ['AG', '1', [10], '1', '268 464 1234'],
  ['AI', '1', [10], '1', '264 235 1234'],
  ['AL', '355', [6, 7, 8, 9], '0', '67 212 3456'],
  ['AM', '374', [8], '0', '77 123456'],
  ['AO', '244', [9], '', '923 123 456'],
  ['AR', '54', [10, 11], '0', '9 11 2345 6789'],
  ['AS', '1', [10], '1', '684 733 1234'],
  ['AT', '43', [4, 5, 6, 7, 8, 9, 10, 11, 12, 13], '0', '664 123456'],
  ['AU', '61', [5, 6, 7, 8, 9, 10, 12], '0', '412 345 678'],
  ['AW', '297', [7], '', '560 1234'],
  ['AX', '358', [5, 6, 7, 8, 9, 10, 11, 12], '0', '41 2345678'],
  ['AZ', '994', [9], '0', '40 123 45 67'],
  ['BA', '387', [8, 9], '0', '61 123 456'],
  ['BB', '1', [10], '1', '246 250 1234'],
  ['BD', '880', [6, 7, 8, 9, 10], '0', '1812 345678'],
  ['BE', '32', [8, 9], '0', '450 00 12 34'],
  ['BF', '226', [8], '', '70 12 34 56'],
  ['BG', '359', [6, 7, 8, 9, 12], '0', '43 012 345'],
  ['BH', '973', [8], '', '3600 1234'],
  ['BI', '257', [8], '', '79 56 12 34'],
  ['BJ', '229', [10], '', '01 95 12 34 56'],
  ['BL', '590', [9], '0', '690 00 12 34'],
  ['BM', '1', [10], '1', '441 370 1234'],
  ['BN', '673', [7], '', '712 3456'],
  ['BO', '591', [8, 9], '0', '71234567'],
  ['BQ', '599', [7], '', '318 1234'],
  ['BR', '55', [8, 9, 10, 11], '0', '11 96123 4567'],
  ['BS', '1', [10], '1', '242 359 1234'],
  ['BT', '975', [7, 8], '', '17 12 34 56'],
  ['BW', '267', [7, 8, 10], '', '71 123 456'],
  ['BY', '375', [6, 7, 8, 9, 10, 11], '8', '29 491 19 11'],
  ['BZ', '501', [7, 11], '', '622 1234'],
  ['CA', '1', [7, 10], '1', '506 234 5678'],
  ['CC', '61', [6, 7, 8, 9, 10, 12], '0', '412 345 678'],
  ['CD', '243', [7, 8, 9, 10], '0', '991 234 567'],
  ['CF', '236', [8], '', '70 01 23 45'],
  ['CG', '242', [9], '', '06 123 4567'],
  ['CH', '41', [9, 12], '0', '78 123 45 67'],
  ['CI', '225', [10], '', '01 23 45 6789'],
  ['CK', '682', [5], '', '71 234'],
  ['CL', '56', [9, 10, 11], '', '2 2123 4567'],
  ['CM', '237', [8, 9], '', '6 71 23 45 67'],
  ['CN', '86', [7, 8, 9, 10, 11, 12], '0', '131 2345 6789'],
  ['CO', '57', [8, 10, 11], '0', '321 1234567'],
  ['CR', '506', [8, 10], '', '8312 3456'],
  ['CU', '53', [6, 7, 8, 10], '0', '5 1234567'],
  ['CV', '238', [7], '', '991 12 34'],
  ['CW', '599', [7, 8], '', '9 518 1234'],
  ['CX', '61', [6, 7, 8, 9, 10, 12], '0', '412 345 678'],
  ['CY', '357', [8], '', '96 123456'],
  ['CZ', '420', [9, 10, 11, 12], '', '601 123 456'],
  ['DE', '49', [4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15], '0', '1512 3456789'],
  ['DJ', '253', [8], '', '77 83 10 01'],
  ['DK', '45', [8], '', '34 41 23 45'],
  ['DM', '1', [10], '1', '767 225 1234'],
  ['DO', '1', [10], '1', '809 234 5678'],
  ['DZ', '213', [8, 9], '0', '551 23 45 67'],
  ['EC', '593', [8, 9, 10, 11], '0', '99 123 4567'],
  ['EE', '372', [7, 8, 10], '', '5123 4567'],
  ['EG', '20', [8, 9, 10], '0', '10 01234567'],
  ['EH', '212', [9], '0', '6 50 12 34 56'],
  ['ER', '291', [7], '0', '7 123 456'],
  ['ES', '34', [9], '', '612 34 56 78'],
  ['ET', '251', [9], '0', '91 123 4567'],
  ['FI', '358', [5, 6, 7, 8, 9, 10, 11, 12], '0', '41 2345678'],
  ['FJ', '679', [7, 11], '', '701 2345'],
  ['FK', '500', [5], '', '51234'],
  ['FM', '691', [7], '', '350 1234'],
  ['FO', '298', [6], '', '21 12 34'],
  ['FR', '33', [9], '0', '6 12 34 56 78'],
  ['GA', '241', [7, 8], '', '06 03 12 34'],
  ['GB', '44', [7, 9, 10], '0', '7400 123456'],
  ['GD', '1', [10], '1', '473 403 1234'],
  ['GE', '995', [9], '0', '555 12 34 56'],
  ['GF', '594', [9], '0', '694 20 12 34'],
  ['GG', '44', [7, 9, 10], '0', '7781 123456'],
  ['GH', '233', [8, 9], '0', '23 123 4567'],
  ['GI', '350', [8], '', '57123456'],
  ['GL', '299', [6], '', '22 12 34'],
  ['GM', '220', [7, 9], '', '301 2345'],
  ['GN', '224', [8, 9], '', '601 12 34 56'],
  ['GP', '590', [9], '0', '690 00 12 34'],
  ['GQ', '240', [9], '', '222 123 456'],
  ['GR', '30', [10, 11, 12], '', '691 234 5678'],
  ['GT', '502', [8, 11], '', '5123 4567'],
  ['GU', '1', [10], '1', '671 300 1234'],
  ['GW', '245', [7, 9], '', '955 012 345'],
  ['GY', '592', [7], '', '609 1234'],
  ['HK', '852', [5, 6, 7, 8, 9, 11], '', '5123 4567'],
  ['HN', '504', [8, 11], '', '9123 4567'],
  ['HR', '385', [7, 8, 9], '0', '92 123 4567'],
  ['HT', '509', [8], '', '34 10 1234'],
  ['HU', '36', [8, 9], '06', '20 123 4567'],
  ['ID', '62', [7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17], '0', '812 345 678'],
  ['IE', '353', [7, 8, 9, 10], '0', '85 012 3456'],
  ['IL', '972', [7, 8, 9, 10, 11, 12], '0', '50 234 5678'],
  ['IM', '44', [10], '0', '7924 123456'],
  ['IN', '91', [8, 9, 10, 11, 12, 13], '0', '81234 56789'],
  ['IO', '246', [7], '', '380 1234'],
  ['IQ', '964', [8, 9, 10], '0', '791 234 5678'],
  ['IR', '98', [4, 5, 6, 7, 10], '0', '912 345 6789'],
  ['IS', '354', [7, 9], '', '611 1234'],
  ['IT', '39', [6, 7, 8, 9, 10, 11, 12], '', '312 345 6789'],
  ['JE', '44', [10], '0', '7797 712345'],
  ['JM', '1', [10], '1', '876 210 1234'],
  ['JO', '962', [8, 9], '0', '7 9012 3456'],
  ['JP', '81', [8, 9, 10, 11, 12, 13, 14, 15, 16, 17], '0', '90 1234 5678'],
  ['KE', '254', [7, 8, 9, 10], '0', '712 123456'],
  ['KG', '996', [9, 10], '0', '700 123 456'],
  ['KH', '855', [8, 9, 10], '0', '91 234 567'],
  ['KI', '686', [5, 8], '0', '72001234'],
  ['KM', '269', [7], '', '321 23 45'],
  ['KN', '1', [10], '1', '869 765 2917'],
  ['KP', '850', [8, 10], '0', '192 123 4567'],
  ['KR', '82', [5, 6, 8, 9, 10, 11, 12, 13, 14], '0', '10 2000 0000'],
  ['KW', '965', [7, 8], '', '500 12345'],
  ['KY', '1', [10], '1', '345 323 1234'],
  ['KZ', '7', [10, 14], '8', '771 000 9998'],
  ['LA', '856', [8, 9, 10], '0', '20 23 123 456'],
  ['LB', '961', [7, 8], '0', '71 123 456'],
  ['LC', '1', [10], '1', '758 284 5678'],
  ['LI', '423', [7, 9], '0', '660 234 567'],
  ['LK', '94', [9], '0', '71 234 5678'],
  ['LR', '231', [7, 8, 9], '0', '77 012 3456'],
  ['LS', '266', [8], '', '5012 3456'],
  ['LT', '370', [8], '0', '612 34567'],
  ['LU', '352', [4, 5, 6, 7, 8, 9, 10, 11], '', '628 123 456'],
  ['LV', '371', [8], '', '21 234 567'],
  ['LY', '218', [9], '0', '91 2345678'],
  ['MA', '212', [9], '0', '6 50 12 34 56'],
  ['MC', '377', [8, 9], '0', '6 12 34 56 78'],
  ['MD', '373', [8], '0', '621 12 345'],
  ['ME', '382', [8, 9], '0', '60 123 456'],
  ['MF', '590', [9], '0', '690 00 12 34'],
  ['MG', '261', [9], '0', '32 12 345 67'],
  ['MH', '692', [7], '1', '235 1234'],
  ['MK', '389', [8], '0', '72 345 678'],
  ['ML', '223', [8], '', '65 01 23 45'],
  ['MM', '95', [6, 7, 8, 9, 10], '0', '9 212 3456'],
  ['MN', '976', [8, 9, 10], '0', '8812 3456'],
  ['MO', '853', [7, 8], '', '6612 3456'],
  ['MP', '1', [10], '1', '670 234 5678'],
  ['MQ', '596', [9], '0', '696 20 12 34'],
  ['MR', '222', [8], '', '22 12 34 56'],
  ['MS', '1', [10], '1', '664 492 3456'],
  ['MT', '356', [8], '', '9696 1234'],
  ['MU', '230', [7, 8, 10], '', '5251 2345'],
  ['MV', '960', [7, 10], '', '771 2345'],
  ['MW', '265', [7, 9], '0', '991 23 45 67'],
  ['MX', '52', [10], '', '222 123 4567'],
  ['MY', '60', [8, 9, 10], '0', '12 345 6789'],
  ['MZ', '258', [8, 9], '', '82 123 4567'],
  ['NA', '264', [8, 9], '0', '81 123 4567'],
  ['NC', '687', [6], '', '75 12 34'],
  ['NE', '227', [8], '', '93 12 34 56'],
  ['NF', '672', [6], '', '3 81234'],
  ['NG', '234', [10, 11, 12, 13, 14], '0', '802 123 4567'],
  ['NI', '505', [8], '', '8123 4567'],
  ['NL', '31', [5, 6, 7, 8, 9, 10, 11], '0', '6 12345678'],
  ['NO', '47', [5, 8], '', '40 61 23 45'],
  ['NP', '977', [8, 10, 11], '0', '984 1234567'],
  ['NR', '674', [7], '', '555 1234'],
  ['NU', '683', [4, 7], '', '888 4012'],
  ['NZ', '64', [5, 6, 7, 8, 9, 10, 11, 12, 13, 14], '0', '21 123 4567'],
  ['OM', '968', [7, 8, 9], '', '9212 3456'],
  ['PA', '507', [7, 8, 10, 11], '', '6123 4567'],
  ['PE', '51', [8, 9], '0', '912 345 678'],
  ['PF', '689', [6, 8, 9], '', '87 12 34 56'],
  ['PG', '675', [7, 8], '', '7012 3456'],
  ['PH', '63', [6, 8, 9, 10, 11, 12, 13], '0', '905 123 4567'],
  ['PK', '92', [8, 9, 10, 11, 12], '0', '301 2345678'],
  ['PL', '48', [6, 7, 8, 9, 10], '', '512 345 678'],
  ['PM', '508', [6, 9], '0', '55 12 34'],
  ['PR', '1', [10], '1', '787 234 5678'],
  ['PS', '970', [8, 9, 10], '0', '599 123 456'],
  ['PT', '351', [9], '', '912 345 678'],
  ['PW', '680', [7], '', '620 1234'],
  ['PY', '595', [6, 7, 8, 9, 10, 11], '0', '961 456789'],
  ['QA', '974', [7, 8, 9, 11], '', '3312 3456'],
  ['RE', '262', [9], '0', '692 12 34 56'],
  ['RO', '40', [6, 9], '0', '712 034 567'],
  ['RS', '381', [6, 7, 8, 9, 10, 11, 12], '0', '60 1234567'],
  ['RU', '7', [10, 14], '8', '912 345 67 89'],
  ['RW', '250', [8, 9], '0', '720 123 456'],
  ['SA', '966', [9, 10], '0', '51 234 5678'],
  ['SB', '677', [5, 7], '', '74 21234'],
  ['SC', '248', [7], '', '2 510 123'],
  ['SD', '249', [9], '0', '91 123 1234'],
  ['SE', '46', [6, 7, 8, 9, 10, 12], '0', '70 123 45 67'],
  ['SG', '65', [8, 10, 11], '', '8123 4567'],
  ['SH', '290', [4, 5], '', '51234'],
  ['SI', '386', [5, 6, 7, 8], '0', '31 234 567'],
  ['SJ', '47', [5, 8], '', '41 23 45 67'],
  ['SK', '421', [6, 7, 9], '0', '912 123 456'],
  ['SL', '232', [8], '0', '25 123456'],
  ['SM', '378', [8, 10], '', '66 66 12 12'],
  ['SN', '221', [9], '', '70 123 45 67'],
  ['SO', '252', [6, 7, 8, 9], '0', '7 1123456'],
  ['SR', '597', [6, 7], '', '741 2345'],
  ['SS', '211', [9], '0', '977 123 456'],
  ['ST', '239', [7], '', '981 2345'],
  ['SV', '503', [7, 8, 11], '', '7012 3456'],
  ['SX', '1', [10], '1', '721 520 5678'],
  ['SY', '963', [8, 9], '0', '944 567 890'],
  ['SZ', '268', [8, 9], '', '7612 3456'],
  ['TA', '290', [4], '', '8999'],
  ['TC', '1', [10], '1', '649 231 1234'],
  ['TD', '235', [8], '', '63 01 23 45'],
  ['TG', '228', [8], '', '90 11 23 45'],
  ['TH', '66', [8, 9, 10, 13], '0', '81 234 5678'],
  ['TJ', '992', [9], '', '91 712 3456'],
  ['TK', '690', [4, 5, 6, 7], '', '7290'],
  ['TL', '670', [7, 8], '', '7721 2345'],
  ['TM', '993', [8], '8', '66 123456'],
  ['TN', '216', [8], '', '20 123 456'],
  ['TO', '676', [5, 7], '', '771 5123'],
  ['TR', '90', [7, 10, 12, 13], '0', '501 234 56 78'],
  ['TT', '1', [10], '1', '868 291 1234'],
  ['TV', '688', [5, 6, 7], '', '90 1234'],
  ['TW', '886', [7, 8, 9, 10, 11], '0', '912 345 678'],
  ['TZ', '255', [9], '0', '621 234 567'],
  ['UA', '380', [9, 10], '0', '50 123 4567'],
  ['UG', '256', [9], '0', '712 345678'],
  ['US', '1', [10], '1', '201 555 0123'],
  ['UY', '598', [4, 5, 6, 7, 8, 9, 10, 11, 12, 13], '0', '94 231 234'],
  ['UZ', '998', [9], '', '91 234 56 78'],
  ['VA', '39', [6, 7, 8, 9, 10, 11, 12], '', '312 345 6789'],
  ['VC', '1', [10], '1', '784 430 1234'],
  ['VE', '58', [10], '0', '412 1234567'],
  ['VG', '1', [10], '1', '284 300 1234'],
  ['VI', '1', [10], '1', '340 642 1234'],
  ['VN', '84', [7, 8, 9, 10], '0', '912 345 678'],
  ['VU', '678', [5, 7], '', '591 2345'],
  ['WF', '681', [6, 9], '', '82 12 34'],
  ['WS', '685', [5, 6, 7, 10], '', '72 12345'],
  ['XK', '383', [8, 9, 10, 11, 12], '0', '43 201 234'],
  ['YE', '967', [7, 8, 9], '0', '712 345 678'],
  ['YT', '262', [9], '0', '639 01 23 45'],
  ['ZA', '27', [5, 6, 7, 8, 9, 10], '0', '71 123 4567'],
  ['ZM', '260', [9], '0', '95 5123456'],
  ['ZW', '263', [7, 9, 10], '0', '71 234 5678'],
]

/** For a calling code shared by several countries, the one a pasted number defaults to. */
const MAIN_FOR_CODE: Readonly<Record<string, string>> = { '1': 'US', '7': 'RU', '39': 'IT', '44': 'GB', '47': 'NO', '61': 'AU', '212': 'MA', '262': 'RE', '290': 'SH', '358': 'FI', '590': 'GP', '599': 'CW' }

export const DEFAULT_PHONE_COUNTRY = 'CM'

export const PHONE_COUNTRIES: readonly PhoneCountry[] = ROWS.map(([code, dial, lengths, trunk, sample]) => ({ code, dial, lengths, trunk, sample }))

const BY_CODE = new Map(PHONE_COUNTRIES.map((country) => [country.code, country]))

export function phoneCountry(code: string): PhoneCountry {
  return BY_CODE.get(code) ?? (BY_CODE.get(DEFAULT_PHONE_COUNTRY) as PhoneCountry)
}

/** Names some browsers lack (they return the bare code). */
const FALLBACK_NAMES: Readonly<Record<string, string>> = { EH: 'Western Sahara' }

/** Country names in the reader's language, falling back to the code. */
export function countryName(code: string, locale = 'en'): string {
  let name: string | undefined
  try {
    name = new Intl.DisplayNames([locale], { type: 'region' }).of(code)
  } catch {
    name = undefined
  }
  return name !== undefined && name !== code ? name : FALLBACK_NAMES[code] ?? code
}

/** Countries for a picker: the default first, then the rest by name. */
export function phoneCountryOptions(locale = 'en'): { code: string; dial: string; name: string }[] {
  const named = PHONE_COUNTRIES.map((country) => ({ code: country.code, dial: country.dial, name: countryName(country.code, locale) }))
  const first = named.filter((country) => country.code === DEFAULT_PHONE_COUNTRY)
  const rest = named.filter((country) => country.code !== DEFAULT_PHONE_COUNTRY).sort((a, b) => a.name.localeCompare(b.name, locale))
  return [...first, ...rest]
}

/** The national number's digits, without a trunk prefix the plan does not need. */
export function nationalDigits(countryCode: string, typed: string): string {
  const country = phoneCountry(countryCode)
  const digits = typed.replace(/\D/g, '')
  if (country.trunk !== '' && digits.startsWith(country.trunk)) {
    const stripped = digits.slice(country.trunk.length)
    // A national number never starts with its own trunk prefix, so drop it when what is left is a valid length.
    if (country.lengths.includes(stripped.length)) return stripped
  }
  return digits
}

/** True when the typed number has a length this country allows. */
export function isPhoneComplete(countryCode: string, typed: string): boolean {
  return phoneCountry(countryCode).lengths.includes(nationalDigits(countryCode, typed).length)
}

/** "9", "8 or 9", "5 to 12": the digit counts a country allows. */
function lengthText(lengths: readonly number[]): string {
  if (lengths.length === 1) return String(lengths[0])
  const contiguous = lengths.every((size, index) => index === 0 || size === lengths[index - 1] + 1)
  if (contiguous && lengths.length > 2) return `${lengths[0]} to ${lengths[lengths.length - 1]}`
  return `${lengths.slice(0, -1).join(', ')} or ${lengths[lengths.length - 1]}`
}

/** The message for a number whose length does not fit the chosen country. */
export function phoneLengthMessage(countryCode: string, locale = 'en'): string {
  const country = phoneCountry(countryCode)
  return `Check the number: numbers in ${countryName(country.code, locale)} (+${country.dial}) have ${lengthText(country.lengths)} digits after the code.`
}

/** The international number, e.g. +237671234567; '' when nothing was typed. */
export function toInternational(countryCode: string, typed: string): string {
  const digits = nationalDigits(countryCode, typed)
  return digits === '' ? '' : `+${phoneCountry(countryCode).dial}${digits}`
}

/** "+237 6 71 23 45 67"-style text for showing a number back to the person (grouped like the country's sample). */
export function formatInternational(countryCode: string, typed: string): string {
  const country = phoneCountry(countryCode)
  const digits = nationalDigits(countryCode, typed)
  const pattern = country.sample.split(' ').map((group) => group.replace(/\D/g, '').length)
  let groups: string[]
  if (pattern.reduce((sum, size) => sum + size, 0) === digits.length) {
    let at = 0
    groups = pattern.map((size) => digits.slice(at, (at += size)))
  } else {
    groups = digits.match(/.{1,3}/g) ?? []
  }
  return `+${country.dial} ${groups.join(' ')}`.trim()
}

/**
 * A number typed or pasted with its own calling code ("+44 7400…", "00237…"):
 * the country it belongs to and the rest of the number. The current country
 * wins when it shares the calling code. Null when the text has no calling code.
 */
export function splitInternational(text: string, currentCountry = DEFAULT_PHONE_COUNTRY): { country: string; national: string } | null {
  const trimmed = text.trim()
  if (!trimmed.startsWith('+') && !trimmed.startsWith('00')) return null
  const all = trimmed.replace(/\D/g, '')
  const digits = trimmed.startsWith('00') ? all.slice(2) : all
  // Calling codes are prefix-free, so at most one length matches.
  for (let size = 1; size <= 3; size++) {
    const dial = digits.slice(0, size)
    const matches = PHONE_COUNTRIES.filter((country) => country.dial === dial)
    if (matches.length === 0) continue
    const current = matches.find((country) => country.code === currentCountry)
    const code = current?.code ?? MAIN_FOR_CODE[dial] ?? matches[0].code
    return { country: code, national: digits.slice(size) }
  }
  return null
}
