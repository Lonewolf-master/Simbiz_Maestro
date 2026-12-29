import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import { Button } from './ui.tsx'
import type { MfaEnrollment } from '../lib/endpoints.ts'

/** QR code for an otpauth URI, drawn in the browser. */
export function QrCode({ uri }: { uri: string }) {
  const [src, setSrc] = useState<string | null>(null)
  useEffect(() => {
    let active = true
    // Rendered locally: the secret never goes to a third-party QR service.
    QRCode.toDataURL(uri, { margin: 1, width: 220, errorCorrectionLevel: 'M', color: { dark: '#000000', light: '#ffffff' } })
      .then((url) => {
        if (active) setSrc(url)
      })
      .catch(() => {
        if (active) setSrc(null)
      })
    return () => {
      active = false
    }
  }, [uri])
  return (
    <div className="qr">
      {src === null ? <div className="qr__placeholder" /> : <img src={src} alt="QR code to add SiMBBiZ Admin to your authenticator app" width={220} height={220} />}
    </div>
  )
}

/** The scan step: QR code plus the key to type in by hand. */
export function EnrollmentKey({ enrollment }: { enrollment: MfaEnrollment }) {
  return (
    <>
      <QrCode uri={enrollment.otpauth_uri} />
      <details className="manual-key">
        <summary>Can’t scan? Enter the key instead</summary>
        <p className="muted small">Account: {enrollment.account} · Time-based · 6 digits</p>
        <code className="secret">{enrollment.secret.replace(/(.{4})/g, '$1 ').trim()}</code>
      </details>
    </>
  )
}

/** Shows new recovery codes once, with copy and download, until the person confirms saving them. */
export function RecoveryCodesPanel({ email, codes, doneLabel, onDone }: { email: string; codes: string[]; doneLabel: string; onDone: () => void }) {
  const [saved, setSaved] = useState(false)
  const [copied, setCopied] = useState(false)
  const text = `SiMBBiZ Admin recovery codes for ${email}\nEach code works once.\n\n${codes.join('\n')}\n`

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }

  const download = () => {
    const url = URL.createObjectURL(new Blob([text], { type: 'text/plain' }))
    const link = document.createElement('a')
    link.href = url
    link.download = 'simbiz-admin-recovery-codes.txt'
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  return (
    <div className="stack">
      <ul className="recovery-codes">
        {codes.map((code) => <li key={code}><code>{code}</code></li>)}
      </ul>
      <div className="row">
        <Button icon="copy" onClick={() => void copy()}>{copied ? 'Copied' : 'Copy'}</Button>
        <Button icon="external" onClick={download}>Download</Button>
      </div>
      <label className="check">
        <input type="checkbox" checked={saved} onChange={(event) => setSaved(event.target.checked)} />
        <span>I saved these codes somewhere safe, away from my phone.</span>
      </label>
      <Button variant="primary" disabled={!saved} onClick={onDone}>{doneLabel}</Button>
    </div>
  )
}
