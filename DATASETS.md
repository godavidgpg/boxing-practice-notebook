# 확인한 데이터와 사용 범위

확인일: 2026-10-04 (Asia/Seoul)

## 앱에 포함한 Hugging Face 데이터

원문: https://huggingface.co/datasets/NealBeans/BoxingDataset
리비전: f910be7fb8b5999316ed4985668d0bd404d6f8ba

HF API의 파일 목록과 실제 metadata.jsonl을 직접 확인했다. 파일 목록은 .gitattributes, README.md, metadata.csv, metadata.jsonl이며 영상은 없다. 카드 설명의 “clips”와 실제 저장소에서 제공하는 바이트의 차이를 명시적으로 기록한다.

| 라벨 | 실제 행 수 |
|---|---:|
| head_left_hand | 807 |
| head_right_hand | 390 |
| miss_left_hand | 387 |
| miss_right_hand | 209 |
| block_left_hand | 190 |
| body_left_hand | 111 |
| block_right_hand | 96 |
| body_right_hand | 88 |

합계 2,278행, source_video 고유 그룹 17개. raw 메타데이터는 data/huggingface/boxing-metadata.jsonl에, 원 카드 사본은 README.upstream.md에 보존한다. public/data/huggingface-summary.json은 SHA-256, 리비전, 파일 목록, containsVideos=false, trainedOn=false를 기록한다. 앱의 매니페스트는 영상 경로·구간·촬영 그룹·결과·실제 손을 보존하며 action=null로 둔다.

그룹을 원본 source_video로 묶어 인접 클립 누출을 방지할 수 있지만 서로 다른 카메라가 동일한 선수/경기를 촬영했을 수 있다. 선수 기준 일반화를 주장하려면 선수·경기 식별자를 추가로 주석해야 한다. 헛침을 회피로 변환하거나 왼손 타격을 무조건 잽으로 변환하지 않는다.

카드는 비상업·학술 사용만을 명시한다. 원출처는 [Kaggle Olympic Boxing Punch Classification Video Dataset](https://www.kaggle.com/datasets/piotrstefaskiue/olympic-boxing-punch-classification-video-dataset). 연구 출처는 Stefański, Kozak, Jach, “Boxing Punch Detection with Single Static Camera”, Entropy 26(8), 617 (2024). 실제 영상은 이 구현에서 자동 다운로드하거나 학습에 사용하지 않았다.

## 확인했지만 자동 학습에 넣지 않은 HF 후보

| 저장소 | 확인 리비전 | 실제 확인 내용 | 결정 |
|---|---|---|---|
| yasserouzzine/BoxingPoseDataset | 5f0b5fc2d0d486e84c5037a84d988b5644f54a54 | .gitattributes만 있음, 카드·샘플 없음 | 빈 저장소이므로 제외 |
| TeduAte/boxing-coaching-vlm-dataset | 36c124a075765a870568ba70f16aa4e71a17a27b | 이미지/메시지 parquet, train 67·eval 8, 카드에 라이선스 없음 | 실시간 시간축 동작 인식에 부적합하고 사용 조건 미확인으로 제외 |

위 정보는 조회 당시 API·카드 상태이다. 저장소가 나중에 바뀌어도 현재 앱이 학습한 데이터로 자동 표시하지 않는다.

## 연구 참고

- [BoxingVI 논문](https://arxiv.org/abs/2511.16524): 여섯 펀치 종류, 6,915 클립을 설명하는 연구 참고. 접근 가능한 HF 영상 자료로 확인하지 않았으므로 앱 학습에 사용하지 않음.
- [BoxMAC 논문](https://arxiv.org/abs/2412.18204): 복싱 다중 행동 분류 연구 참고. 이 구현에 데이터나 모델을 포함하지 않음.
- [MediaPipe Pose Landmarker](https://developers.google.com/edge/mediapipe/solutions/vision/pose_landmarker): 앱이 실제 사용하는 사전 학습 신체 관절 모델. 복싱 분류 모델은 아님.

## 개인 동작 데이터 계약

27차원, 신체 크기 정규화, 스탠스의 앞/뒷손으로 정렬한 관절 특징을 저장한다. schemaVersion=1, featureVersion=body-normalized-27-v1. sourceGroup은 같은 촬영 또는 원본 영상을 묶는 ID이다. 영상과 얼굴 이미지 바이트를 영구 저장하지 않는다.

개인 펀치 분류는 DTW 기반 최근접 샘플 비교다. 후보는 규칙 인식기가 먼저 만들고, 거리 <0.55 및 다른 라벨과의 거리 차이 >0.025일 때만 개인 라벨을 적용한다. 임계값은 실제 사용자 검증을 통해 개선해야 한다. 회피와 스텝의 현재 실시간 인식은 규칙 기반이다.

실제 정확도 수치는 아직 없다. tests/engine.test.ts의 합성 궤적은 코드 검증용으로만 사용한다. 공개 영상 결과 라벨은 개인 섀도복싱의 자세 정답이나 실제 명중 정답으로 간주하지 않는다.
