# 공개 배포

- URL: https://dorm-box-training.vudrkd116.chatgpt.site
- 사이트 ID: appgprj_6ac1bd16ea2c819180548d53affa0222
- 버전: 2 (퍼포먼스 캠프)
- 버전 ID: appgprj_6ac1bd16ea2c819180548d53affa0222~appgver_758be0802c9c8191945b6116fd649867
- 배포 ID: appgdep_6ac2589f95a081918927bf368bc224a1
- 배포 상태: succeeded (2026-10-04)
- 공개 범위: public (사용자 명시 승인, 접근 정책 revision 2)
- 소스 커밋: 628ced7adb7c820740480dbf6d36d982f9c429fd

원본 개발 디렉터리는 `dorm-boxing`, Sites의 정적 배포 체크아웃은 형제 디렉터리 `dorm-boxing-publish`이다. 해당 체크아웃의 `.openai/hosting.json`에 사이트 ID와 `static.directory: dist`가 저장되어 있다. 후속 배포도 같은 사이트 ID를 재사용한다.

공식 Sites workflow가 저장소 업로드와 아카이브 생성을 수행했다. Windows에서는 `scripts/publish-sites-windows.mjs`가 PTY의 입력을 메모리 내 파이프로 전달하고 Git Bash 및 tar의 Windows 드라이브 경로 처리를 보완한다. 인증 토큰은 파일이나 명령 인자에 기록하지 않는다. 공식 helper를 교체하거나 수동 Git push/아카이브 제작을 하지 않는다.

배포 대상은 빌드된 앱·정적 모델·WASM·설치 리소스뿐이다. 카메라 영상과 사용자 운동 기록은 포함하지 않는다. 기록은 도메인별 브라우저 저장소에 있으므로 localhost에서 만든 기록은 공개 주소로 자동 이동하지 않는다.
