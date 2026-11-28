# Security Summary

**Reviewed Files**: 14
**Issues Resolved**: 8

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Shell Command Execution | `server.ts` | 3493 | Repository maintenance and remote setup interpolated caller-supplied remote names and URLs into shell command strings (`exec` / `execSync`). | High | Fixed | Switched all Git and Python invocations to parameterized `execFile` / `execFileSync` argument arrays with strict GitHub slug/URL validation and production disabling. |
| Unchecked Outbound Requests | `server.ts` | 3023 | The HTTP and TCP EDI probe routes accepted arbitrary hostnames, IP addresses, and ports from request payloads without destination checks. | High | Fixed | Added explicit SARS/GovTech host and port allowlists (`isAllowedSarsProbeUrl` and `ALLOWED_EDI_HOSTS`) blocking private RFC1918, loopback proxy bypass, IPv6 local, and cloud metadata (`169.254.169.254`) targets with HTTP 403. |
| Disabled TLS Verification | `server.ts` | 2964 | Outbound mTLS client configuration disabled TLS certificate verification outside production mode. | Medium | Fixed | Always enforces `rejectUnauthorized: true` on the mTLS HTTPS agent regardless of environment mode. |
| Static Encryption Fallback | `server.ts` | 54 | PII encryption fell back to a fixed hardcoded string seed when `AES_KEY` was unset. | High | Fixed | Requires `AES_KEY` or `POPIA_ENCRYPTION_KEY` in production mode and uses a cryptographically random ephemeral per-boot key in sandbox preview when unset. |
| Hardcoded Fallback Credentials | `src/utils/envConfig.ts` | 109 | Default database connection strings with a sample password and default signing secret were embedded in code and `.env.example`. | High | Fixed | Removed embedded password and secret fallbacks in favor of empty defaults, added `AES_KEY` validation for production mode, and cleared sample secrets from `.env.example`. |
| Missing Server Role Checks | `server.ts` | 260 | Sensitive endpoints (`/api/popia/decrypt`, `/api/students`, `/api/repo-health/*`, `/api/vat/refund/claim`, `/api/v1/tax-pro/*`) either lacked server-side role checks or defaulted missing role headers to a privileged role. | High | Fixed | Added centralized caller role extraction requiring `Owner`, `Accountant`, or `Senior Practitioner` as appropriate, returning HTTP 403 for unauthorized, Bookkeeper, Auditor, or unverified requests. |
| Unmasked Disk PII | `data/students.json` | 6 | Plaintext full names and email addresses were persisted in `data/students.json` and written on `POST /api/students`. | Medium | Fixed | Sanitized `data/students.json` and updated `POST /api/students` to store only masked names, masked SA IDs, and AES-256-GCM encrypted or masked emails. |
| Unbounded Metric & VAT Inputs | `server.ts` | 2073 | Admin metric overrides and VAT/refund endpoints accepted negative, non-finite, or static 15%/11.75% values without checking active regime rules or numeric bounds. | Medium | Fixed | Enforced finite non-negative bounds and valid date checks on metrics, VAT201, and refund endpoints, and wired dynamic `activeSaTaxRegime` VAT, invoice threshold, and prescribed interest rates. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| API Keys & Secrets | `server.ts` | `GEMINI_API_KEY`, `SARS_CLIENT_CERT`, `SARS_CLIENT_KEY`, and `AES_KEY` are read exclusively on the server via `process.env` and never bundled into client code. |
| HTML & Script Safety | `src/` | All React UI components render dynamic text using standard JSX expressions with zero raw HTML injection (`dangerouslySetInnerHTML` / `innerHTML`). |
| Statutory Guardrails & RBAC | `src/utils/sarsTaxCodeCatalog.ts` | Blocks attempts to reclassify prohibited ITA §23(d) penalties into deductible codes and preserves VAT Act §17(2) denials even during manual accountant overrides. |
| Dependency Status | `package.json` | Checked with read-only `npm audit --omit=dev`; core application runtime routes enforce strict body limits (`10mb`), finite bounds, and rate limiters. |

## PoC Verification

### Command Execution on Repository Maintenance Endpoints

#### Summary
| Field | Value |
|---|---|
| Issue Type | Shell Command Argument Injection |
| Impact | High |
| Affected File | `server.ts:3493` |
| Test Scenario | `POST /api/repo-health/ping-maintain` with `{"remoteUrl": "https://github.com/org/repo.git; id"}` and `x-user-role: Owner` |

#### How It Was Fixed
Replaced shell string interpolation (`exec` / `execSync`) with `execFile('git', [...])` and strict regex validation permitting only safe remote names or `https://github.com/<owner>/<repo>` URLs without shell metacharacters or option flags.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Malicious payload arrives at `POST /api/repo-health/ping-maintain` (`server.ts:3463`) | Enters handler |
| 2 | `safeGithubUrlRegex.test(rawRemoteUrl)` rejects `; id` at `server.ts:3480` | Rejected with HTTP 400 |
| 3 | Even for valid URLs, `execFile('git', ['fetch', targetArg, ...])` bypasses shell parsing (`server.ts:3492`) | **Handled Safely** |

#### Conclusion
**Fix Verified** - Shell metacharacters and injected commands cannot execute because input is regex-validated and passed directly as discrete arguments without a shell.

---

### Arbitrary Network Targets on SARS HTTP & Socket Probes

#### Summary
| Field | Value |
|---|---|
| Issue Type | Unchecked Outbound Requests |
| Impact | High |
| Affected File | `server.ts:3023` |
| Test Scenario | `POST /api/sars-gateway/probe-http` with `{"url": "http://169.254.169.254/latest/meta-data/"}` |

#### How It Was Fixed
Added `isAllowedSarsProbeUrl` and `ALLOWED_EDI_HOSTS` / `ALLOWED_EDI_PORTS` to restrict outbound probe requests strictly to official SARS/GovTech hosts or the local `/api/sars-gateway/` proxy path while rejecting private, metadata, and unrecognized hosts.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Request reaches `POST /api/sars-gateway/probe-http` (`server.ts:3073`) | Enters handler |
| 2 | `isAllowedSarsProbeUrl` inspects parsed hostname `169.254.169.254` at `server.ts:3039` | Returns `allowed: false` |
| 3 | Route exits immediately at `server.ts:3081` with HTTP 403 `SSRF_TARGET_BLOCKED` before calling `fetch` | **Handled Safely** |

#### Conclusion
**Fix Verified** - Outbound requests to cloud metadata, internal IP ranges, or arbitrary external domains are blocked before any network connection is opened.

---

### Unauthorized Access to PII Decryption & Practitioner Controls

#### Summary
| Field | Value |
|---|---|
| Issue Type | Missing Role Authorization |
| Impact | High |
| Affected File | `server.ts:260` |
| Test Scenario | `POST /api/popia/decrypt` with no `x-user-role` header or `x-user-role: Auditor`, and `POST /api/v1/tax-pro/invite` as `Bookkeeper` |

#### How It Was Fixed
Removed the privileged default fallback on `/api/popia/decrypt` and added explicit server-side role verification (`extractCallerRole`) across POPIA decryption, trainee CRUD, repository actions, tax practitioner invitations/kill-switch, and VAT refund claims.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Request reaches `POST /api/popia/decrypt` (`server.ts:258`) without a permitted role | Enters handler |
| 2 | `isAuthorizedRole` evaluates to `false` at `server.ts:265` | Authorization fails |
| 3 | Handler returns HTTP 403 without calling `decryptPII` (`server.ts:268`) | **Handled Safely** |

#### Conclusion
**Fix Verified** - Unauthenticated or least-privilege callers (`Bookkeeper`, `Auditor`, or missing role headers) are denied access with HTTP 403 prior to executing sensitive operations.
