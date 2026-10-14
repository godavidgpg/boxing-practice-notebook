# 검증 기록

2026-10-04 (Asia/Seoul)

| 검사 | 실제 결과 |
|---|---|
| npm test | 19/19 통과. 합성 관절·상태 시나리오 회귀 검사 |
| TypeScript / 프로덕션 빌드 | 통과. 필수 모델·WASM·Worker·HF 파일 누락 검사 포함 |
| 실제 브라우저 Worker | MediaPipe Full 모델 초기화와 빈 이미지 추론 성공. landmark 0개, 카메라 접근 없음 |
| 기본 모드 UI | 체험 잽 성공, 코치 점검 피격, 30초 평가·IndexedDB 저장 확인 |
| 스텝 UI | 사우스포 기본값, 왼쪽 스텝 성공, 일시 정지·중도 종료·평가 확인 |
| 결투 UI | 머리 가드에 막힌 잽, 상대 공격 8회/피격 8회, 공격·방어 합계식 확인 |
| 데이터 연결 | HF 2,278행·17개 source_video·8개 라벨 실제 표시 확인 |
| 화면 | 데스크톱 화면과 375×812 크기 흉내 확인. 모바일 뷰포트 375px, 문서 폭 360px로 가로 넘침 없음 |
| Windows 실행 스크립트 | Start/Stop PowerShell 구문 검사 통과. 브라우저 자동 실행 자체는 별도로 수행하지 않음 |

회귀 검사는 조기/늦은 회피, 훅에서의 덕, 머리 가드와 몸통 타격 구분, 공격 중복, 관측 공백, 코치 점검 지연·쿨다운·공격 후 유예, 가드 복귀, 양 스탠스, 합계식과 점수, DTW·그룹 분리·잘못된 샘플 입력을 포함한다.

실제 사람의 복싱 동작 영상, 사용자 기숙사 카메라의 정확도, 저조도/빠른 주먹/얼굴 가려짐, 실제 모바일 기기의 성능을 검증한 결과는 없다. 공개 복싱 데이터로 모델을 학습하지 않았다. 합성 테스트의 통과 수를 동작 인식률로 해석하지 않는다.

첫 빈 이미지 추론에서 약 542ms가 관측되었으며, 초기화/워밍업 비용을 포함하는 단일 측정이다. 지속적인 프레임 처리 성능이나 초기 기획의 150ms 목표 달성 근거로 사용하지 않는다.

## 2026-10-04 · Light studio redesign

- Production build and all 19 engine tests pass after the redesign.
- Browser-verified: mode selection, expandable setup, demo punch, pause, finish/report and data navigation. No console errors during this flow.
- Responsive checks at 375 × 812, 768 × 1024 and 1440 × 900: document width stays within the viewport. Mobile mode artwork and labels have separate vertical space.
- Original SVG mode artwork and Canvas mitt/footwork/opponent graphics replace the earlier dark arena. Attack states and scored outcomes drive animation; collision/scoring code is unchanged.
- CSS and Canvas include reduced-motion handling. The OS setting was not toggled during browser validation.
- Updated visual direction and reference sources: design-system/dorm-boxing/pages/training.md.

## 2026-10-04 · Upper-body calibration and preparation time

- Regression suite: 25/25 pass, including missing/invalid hip and foot coordinates, optional hip loss, five-second preparation exclusion, delayed preparation frames, slow capture, reasoned timeout and upper-body guard-coach operation.
- Preparation is 5 seconds; capture is 3 seconds, extending to at most 8 seconds if necessary. No automatic retry. Requirements and failure reasons are visible.
- Basic/duel calibration and observation require only face, shoulders, elbows and wrists. Step mode keeps full-body requirements and requires a fresh calibration when switching framing.
- Upper-body torso proportions use visible hips at calibration when reliable, otherwise a shoulder-based estimate. Hidden hips are never treated as measured coordinates or allowed to interrupt training.
- Browser diagnostic with real local MediaPipe: blank frame returned zero landmarks; rendering and the following animation frame both passed (237 ms inference for this one diagnostic frame). This fixes the UI freeze when the user leaves the camera view.
- Production build passed. This validates the software paths; live recognition with the user's actual camera/framing still needs user testing.

## 2026-10-04 · Clickable start and hands-free return

- Start eligibility now depends on camera connection and completed calibration, not the live pose disturbed by using the mouse.
- Start and resume both allow five seconds to return to position, then wait for a fresh valid pose. Step mode still requires visible feet. No round time or attacks are processed during preparation.
- Pending starts can be cancelled. Switching away from the training page or hiding the tab cancels the pending start.
- 28/28 regression tests and production build passed. Browser demo verified countdown at a frozen 01:00, cancellation, automatic start, pause, resume preparation, and resume cancellation with elapsed time unchanged. No browser console errors.

## 2026-10-04 · Measurement, room workouts and mobile web

- 42/42 automated tests pass. Added fixed cases for body-jab target height, retracted-wrist contact, unknown exclusion, hidden torso, personal-height capture, exercise cycles, sustained plank alignment, camera gaps and pause/resume. Lunge preview changes were rechecked with all 7 workout tests passing.
- Browser end-to-end synthetic push-up preview completed 30 seconds, confirmed 9 repetitions, showed its evaluation and saved a clearly labelled DEMO record. The record survived reloading the page. This is not a real-person accuracy result.
- Real IndexedDB diagnostic using an isolated fixture verified version 1 session/sample preservation and version 2 workout writes/reads. The fixture was removed afterwards; user records were untouched.
- 390×844 and 360×800 viewport checks: all four exercise cards, mobile controls and plank selection visible; no horizontal document overflow (375px and 345px layout widths respectively, with scrollbar). These are desktop browser viewport checks, not iOS/Android hardware tests.
- Local MediaPipe GPU worker blank-frame diagnostic: first run first-frame initialization took 6613ms. A subsequent five-frame run measured 1752, 25, 62, 30, 35ms; post-warmup mean 38ms. This exposes startup overhead and does not establish person-tracking throughput or accuracy. Empty-landmark rendering and subsequent animation frame passed.
- Production type check/build and generated service-worker syntax check passed. Install icons (180/192/512px), manifest, shell precache and on-use model caching are generated with the build. Main-thread GPU/CPU fallback exists for browsers that cannot initialize the worker; that fallback and actual mobile installation/cameras remain unverified.
- Sources, rule thresholds, limitations and hypotheses: MEASUREMENT.md. HTTPS/mobile installation: MOBILE.md. No live video, biometrics or personal records are included in the static deployment bundle.

## 2026-10-04 · Public HTTPS deployment

- Sites version 1 published successfully at https://dorm-box-training.vudrkd116.chatgpt.site with explicitly authorized public access. Source/deployment identifiers and repeatable Windows helper notes: DEPLOYMENT.md.
- Anonymous HTTP HEAD checks returned 200 for the root, manifest, pose worker, full pose model, SIMD WASM and service worker. MIME types include application/manifest+json, application/octet-stream and application/wasm as appropriate.
- The production browser loaded the boxing page and switched to all four bodyweight exercise cards successfully. Screenshot: artifacts/workout-public.png.
- Production GPU worker diagnostic passed five blank frames, zero landmarks, empty-landmark rendering and subsequent animation frame. Timings: 10345, 401, 193, 144, 184ms (post-first-frame mean 231ms). This is deployment-path validation on this desktop environment; it is not a real-person accuracy or mobile performance measurement.
- iPhone/Android camera, installation, thermal behavior and real-person recognition remain unverified on physical devices. Public hosting does not migrate localhost IndexedDB records.

## 2026-10-04 · Performance camp upgrade

- 50/50 tests pass. Camp tests cover wrong/unknown reaction exclusion, same-condition baseline eligibility/minimum samples, sparse half-round withholding, effort and 7-day demo exclusion, random cue selection, tighter precision target, observation-gap recovery exclusion and old-record compatibility.
- Production TypeScript check/build passed; final assets app-CA_gJRTe.js and app-eyAviAEf.css; service worker cache dorm-box-b9816e9b0f15.
- Browser verified camp → light 30-second preset → five-second preparation → random cues → manual finish/report → RPE 4 save (1.5 AU for a 22-second DEMO round). Reopening the app and the report preserved RPE and existing earlier records. DEMO excluded from the camera-only camp load sum.
- 390×844 and 360×800 viewport QA passed after fixing the five-item menu overflow at 360px. Final 360px document layout width 345px; 390px width 375px with scrollbar. Real mobile hardware not tested.
- Missing samples show unavailable values; no camera/body-power accuracy claims. Source citations and measurement contract: CAMP.md.
- Sites version 2 succeeded at the existing public HTTPS URL. Browser confirmed the deployed Camp menu and its three training cards; proof saved at artifacts/camp-public.png. No console errors in final local UI QA. Camera/model code is unchanged by this release; live human recognition and physical phone validation remain outstanding limitations.
