# 원격 지원 시스템 (OneClick) 프로그램 계획서

본 계획서는 웹 브라우저 기반의 저지연 실시간 원격 지원 및 화면 안내 가이드 시스템인 **OneClick**의 설계, 기술 아키텍처 및 구현 사양을 정의합니다.

---

## 1. 프로젝트 개요

- **프로젝트명**: OneClick (원격 지원 시스템)
- **개발 목적**: 별도의 무거운 원격 지원 소프트웨어 설치 없이, 웹 브라우저만으로 상대방의 화면을 실시간으로 확인하고 마우스 클릭 좌표를 통해 행동 요령을 시각적으로 안내할 수 있는 라이트웨이트 P2P 원격 지원 솔루션을 제공합니다.
- **주요 타겟**: 디지털 기기 사용에 익숙하지 않은 고령자 및 비전문가를 지원하고자 하는 고객 센터, 도우미, IT 지원 부서.

---

## 2. 주요 기능 및 요구사항

### 2.1 도우미 (Helper) 기능
- **원격 지원 세션 생성**: 고유한 방 식별 코드(Room ID)가 포함된 클라이언트 접속용 링크를 원클릭으로 생성합니다.
- **간편 공유**: 생성된 접속 링크를 클립보드에 복사하거나 카카오톡 앱 호출 연동, Web Share API(기기 자체 공유)를 사용하여 상대방에게 쉽게 전송합니다.
- **실시간 화면 수신**: WebRTC 피어 커넥션(P2P)을 통하여 고객이 전송하는 고해상도 화면 스트림을 실시간으로 렌더링합니다.
- **마우스 클릭 피드백 전송**: 수신되는 화면 위 특정 지점을 마우스로 클릭하면, 화면 비디오의 가로/세로 비율 좌표(0~1 사이 값)를 계산하여 실시간으로 상대방 브라우저로 전송합니다.
- **실시간 채팅**: 화면을 보면서 타이핑으로 고객에게 안내 메시지를 전송하고 받을 수 있습니다.

### 2.2 원격 지원 고객 (Client) 기능
- **간편 접속**: 도우미로부터 수신한 URL 링크 클릭만으로 전용 클라이언트 웹 페이지로 진입합니다.
- **브라우저 및 보안 환경 자동 감지**:
  - **HTTPS/Localhost 점검**: WebRTC 미디어 캡처 표준 정책에 따라 안전한 연결 환경이 아닐 경우 경고 화면을 표시하고 사용을 차단합니다.
  - **모바일 환경 점검**: 모바일 웹 브라우저에서는 화면 공유 API(`getDisplayMedia`)가 지원되지 않으므로 모바일 감지 시 PC 브라우저 사용 안내 및 공유 주소 복사 기능을 노출합니다.
  - **카카오톡 인앱 브라우저 점검**: 카카오톡 내부 브라우저에서 링크가 열렸을 경우, 미디어 접근 권한 획득을 위해 외부 브라우저(크롬, 사파리 등)로 강제 자동 전환 주소를 호출합니다.
- **화면 공유 승인**: 도우미가 접속하여 대기 상태가 되면 원격 지원 승인 버튼이 활성화되며, 클릭 시 브라우저 시스템 팝업을 통해 화면 전체 또는 특정 창 공유를 승인합니다.
- **실시간 가이드 포인터 렌더링**: 도우미가 원격 제어판 화면을 클릭할 때마다, 클라이언트의 전체 뷰포트에 빨간색 원형 가이드 리플(파동) 애니메이션과 포인터를 동적으로 생성하여 조작 위치를 시각적으로 보여줍니다.
- **양방향 실시간 채팅**: 도우미의 지시 사항을 실시간으로 수신하고 이에 대응하는 답장을 작성하여 전송할 수 있습니다.

---

## 3. 시스템 아키텍처 및 기술 스택

### 3.1 기술 스택
- **런타임**: Node.js
- **웹 프레임워크**: Express (정적 리소스 및 웹 라우팅)
- **실시간 통신 (Signaling)**: Socket.io
- **P2P 미디어 스트리밍**: WebRTC (RTCPeerConnection API)
- **프론트엔드 스타일링**: Vanilla CSS3 (현대적인 Glassmorphism, 다크 모드 인터페이스, 반응형 레이아웃)
- **프론트엔드 로직**: Vanilla JavaScript (ES6+)

### 3.2 디렉토리 구조
```text
/
├── server.js               # Node.js 웹 및 Socket.io 서버 엔트리포인트
├── package.json            # Node.js 의존성 관리 설정 파일
├── package-lock.json       # 고정된 라이브러리 버전 잠금
├── .gitignore              # git 저장소 제외 목록
├── public/                 # 웹 정적 리소스 폴더
│   ├── index.html          # 도우미 제어판 UI
│   ├── client.html         # 원격 지원 수혜 고객 UI
│   ├── app.js              # 도우미 및 고객 양방향 클라이언트 프론트 로직
│   └── style.css           # 반응형 다크 테마 통합 스타일시트
└── README.md               # 프로젝트 간략 설명 및 실행 가이드
```

### 3.3 WebRTC Signaling 및 데이터 통신 흐름
OneClick은 아래 흐름을 통해 방화벽을 통과하고 피어 간 실시간 화면 미디어 공유를 설정합니다.

```mermaid
sequenceDiagram
    autonumber
    actor Helper as 도우미 (Host)
    participant Server as 시그널링 서버 (Socket.io)
    actor Client as 고객 (Client)

    Helper->>Server: 방 생성 요청 (join-room, role: helper)
    Note over Helper: 대기 화면 진입 및 링크 복사
    Client->>Server: 방 참여 요청 (join-room, role: client)
    Server-->>Helper: user-joined (client 입장 알림)
    Helper->>Server: helper-presence (대기 중 확인)
    Server-->>Client: helper-presence (도우미 활성화 감지)
    Note over Client: '화면 공유 승인' 버튼 활성화

    Client->>Client: getDisplayMedia 화면 캡처 승인
    Client->>Server: WebRTC Offer 전송 (webrtc-offer)
    Server-->>Helper: WebRTC Offer 전달
    Helper->>Server: WebRTC Answer 전송 (webrtc-answer)
    Server-->>Client: WebRTC Answer 전달

    Note over Helper, Client: ICE Candidate 교환 완료 및 P2P 미디어 채널 형성
    Client->>Helper: 실시간 화면 비디오 스트림 전송 (P2P)

    Note over Helper: 화면 모니터링 중 특정 지점 클릭
    Helper->>Server: pointer-event (click, x/y 비율 좌표)
    Server-->>Client: pointer-event (click, x/y 비율 좌표)
    Note over Client: 브라우저 뷰포트 내 좌표 변환 후 가이드 핑 & 리플 애니메이션 렌더링
```

---

## 4. 상세 설계 및 데이터 모델

### 4.1 소켓.io 통신 이벤트 모델

| 이벤트명 | 전송 방향 | 데이터 객체 구조 | 상세 설명 |
| :--- | :--- | :--- | :--- |
| `join-room` | Client/Helper -> Server | `{ roomId: string, role: 'helper' \| 'client' }` | 해당 방에 지정된 역할로 입장 요청 |
| `user-joined` | Server -> Client/Helper | `{ socketId: string, role: string }` | 상대 피어가 입장했음을 대상 룸에 통보 |
| `helper-presence`| Helper -> Server -> Client | `{ roomId: string }` | 도우미가 이미 접속하여 대기 중임을 고객 측에 통보 |
| `client-presence`| Client -> Server -> Helper | `{ roomId: string }` | 고객이 이미 접속하여 대기 중임을 도우미 측에 통보 |
| `webrtc-offer` | Client -> Server -> Helper | `RTCSessionDescriptionInit` (Offer) | 클라이언트가 생성한 화면 스트림 제안 설명 전달 |
| `webrtc-answer` | Helper -> Server -> Client | `RTCSessionDescriptionInit` (Answer) | 도우미가 화면 수락 후 생성한 세션 응답 설명 전달 |
| `webrtc-candidate`| Client <-> Server <-> Helper | `RTCIceCandidate` | P2P 홀 펀칭을 위한 ICE candidate 연결 정보 교환 |
| `pointer-event` | Client <-> Server <-> Client | `{ type: 'click' \| 'chat', x: number, y: number, text: string }` | 도우미 클릭 좌표(비율값) 혹은 양방향 채팅 전송 |

### 4.2 화면 좌표 비율 연산 공식
도우미가 자신의 화면 해상도나 비디오 크기에 구애받지 않고, 상대방 화면에 정확한 위치를 표시하기 위해 **상대 좌표 비율(Relative Ratio)** 방식을 사용합니다.

1. **비디오 컨테이너 비율 분석**: 비디오 영역의 빈 영역(Letterbox 또는 Pillarbox)을 계산하여 실제 화면 콘텐츠 영역만 필터링합니다.
2. **도우미 클릭 입력값 보정**:
   $$\text{xRatio} = \frac{e.clientX - \text{rect.left} - \text{offsetX}}{\text{actualWidth}}$$
   $$\text{yRatio} = \frac{e.clientY - \text{rect.top} - \text{offsetY}}{\text{actualHeight}}$$
3. **고객 화면 좌표 복원**:
   $$\text{posX} = \text{xRatio} \times \text{window.innerWidth}$$
   $$\text{posY} = \text{yRatio} \times \text{window.innerHeight}$$

---

## 5. 보안 및 기술적 한계 고려사항

- **HTTPS 환경 제한**: WebRTC 미디어 캡처 API는 웹 보안 표준 규정에 따라 무조건 안전한 컨텍스트(`window.isSecureContext`)인 HTTPS 또는 로컬 샌드박스(`localhost`)에서만 미디어 소스를 획득할 수 있습니다.
- **모바일 화면 공유의 불가성**: Apple iOS 및 Google Android 모바일 브라우저는 보안 및 배터리 절약 정책으로 웹뷰 내에서 `getDisplayMedia` API 호출을 제한합니다. 따라서 모바일 기기는 수신(Helper)만 가능하며, 송신(Client)은 데스크톱 환경으로 한정됩니다.
- **네트워크 방화벽 통과 (NAT)**: 본 시스템은 구글의 무료 공용 STUN 서버를 기본으로 탑재하여 대다수의 홈 네트워크나 일반 망에서는 P2P 홀펀칭이 성공합니다. 다만, 기업 방화벽이나 대칭형 NAT(Symmetric NAT)가 구성된 특수 기업 망에서는 통신이 끊어질 수 있으므로 프로덕션 배포 시 TURN 서버(예: Coturn)를 연동해야 합니다.
