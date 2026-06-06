// 소켓 인스턴스 초기화
const socket = io();

// 전역 변수
let roomId = null;
let role = null; // 'helper' 또는 'client'
let peerConnection = null;
let localStream = null;
let pointerTimeout = null;
let alertHideTimeout = null;

// HTTP 및 HTTPS 환경 모두 대응 가능한 클립보드 복사 함수
function copyToClipboard(text) {
  if (navigator.clipboard && window.isSecureContext) {
    return navigator.clipboard.writeText(text);
  } else {
    const textArea = document.createElement('textarea');
    textArea.value = text;
    textArea.style.position = 'fixed';
    textArea.style.top = '0';
    textArea.style.left = '0';
    textArea.style.opacity = '0';
    document.body.appendChild(textArea);
    textArea.focus();
    textArea.select();
    
    let success = false;
    try {
      success = document.execCommand('copy');
    } catch (err) {
      console.error('클립보드 복사 에러:', err);
    }
    document.body.removeChild(textArea);
    
    if (success) {
      return Promise.resolve();
    } else {
      return Promise.reject(new Error('복사 실패'));
    }
  }
}

// 커스텀 프리미엄 미니 알림창 노출 함수 (확인 버튼 없이 5초 후 자동 소멸)
function showCustomAlert(message) {
  let overlay = document.getElementById('custom-alert');
  if (!overlay) {
    overlay = document.createElement('div');
    overlay.id = 'custom-alert';
    overlay.className = 'custom-alert-overlay';
    overlay.innerHTML = `
      <div class="custom-alert-box">
        <p id="custom-alert-msg"></p>
      </div>
    `;
    document.body.appendChild(overlay);
  }
  document.getElementById('custom-alert-msg').innerHTML = message;
  overlay.style.display = 'flex';

  // 5초 후 자동 종료
  clearTimeout(alertHideTimeout);
  alertHideTimeout = setTimeout(() => {
    overlay.style.display = 'none';
  }, 5000);
}

// 알림창 즉시 숨김 함수
function hideCustomAlert() {
  const overlay = document.getElementById('custom-alert');
  if (overlay) {
    overlay.style.display = 'none';
  }
}

// STUN 서버 설정 (구글 무료 서버 이용)
const peerConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' }
  ]
};

// 역할 판별 및 초기화
document.addEventListener('DOMContentLoaded', () => {
  const urlParams = new URLSearchParams(window.location.search);
  const roomParam = urlParams.get('room');

  if (roomParam) {
    // 상대방(Client) 화면인 경우
    role = 'client';
    roomId = roomParam;
    initClient();
  } else {
    // 제어 요청자(Helper) 화면인 경우
    role = 'helper';
    initHelper();
  }
});

// ==========================================
// 1. 제어 요청자 (Helper) 로직
// ==========================================
function initHelper() {
  const btnCreateSession = document.getElementById('btn-create-session');
  const btnCopyLink = document.getElementById('btn-copy-link');
  const btnKakaoShare = document.getElementById('btn-kakao-share');
  const btnNativeShare = document.getElementById('btn-native-share');
  const sessionInfoArea = document.getElementById('session-info-area');
  const clientLinkSpan = document.getElementById('client-link');
  const setupCard = document.getElementById('setup-card');
  const remoteControlBoard = document.getElementById('remote-control-board');
  const sessionIdVal = document.getElementById('session-id-val');
  const remoteVideo = document.getElementById('remote-video');
  const btnTerminate = document.getElementById('btn-terminate');
  
  // 채팅 요소
  const chatInput = document.getElementById('chat-input');
  const btnSendChat = document.getElementById('btn-send-chat');
  const chatBox = document.getElementById('chat-box');

  let clientUrl = '';

  // 세션 생성 버튼 클릭
  btnCreateSession.style.display = 'block';
  btnCreateSession.addEventListener('click', () => {
    // 랜덤 6자리 방 코드 생성
    roomId = Math.random().toString(36).substring(2, 8).toUpperCase();
    clientUrl = `${window.location.origin}/client.html?room=${roomId}`;
    
    // UI 업데이트
    clientLinkSpan.textContent = clientUrl;
    btnCreateSession.style.display = 'none';
    sessionInfoArea.style.display = 'block';
    sessionIdVal.textContent = roomId;
    
    // 소켓 서버 조인
    socket.emit('join-room', { roomId, role: 'helper' });
    appendSystemMessage('원격 대기실이 생성되었습니다. 상대방 접속을 대기합니다.');
  });

  // 링크 복사 버튼 클릭
  btnCopyLink.addEventListener('click', () => {
    copyToClipboard(clientUrl).then(() => {
      btnCopyLink.textContent = '복사 완료!';
      btnCopyLink.style.background = 'var(--text-success)';
      setTimeout(() => {
        btnCopyLink.textContent = '복사';
        btnCopyLink.style.background = 'rgba(255, 255, 255, 0.05)';
      }, 2000);
    }).catch(err => {
      console.error('복사 실패:', err);
    });
  });

  // 카카오톡 공유 버튼 클릭 (클립보드 복사 후 카카오톡 앱 실행)
  btnKakaoShare.addEventListener('click', () => {
    copyToClipboard(clientUrl).then(() => {
      // 1. 위에 있는 복사 버튼도 동일하게 "복사 완료!"로 일시 변경
      btnCopyLink.textContent = '복사 완료!';
      btnCopyLink.style.background = 'var(--text-success)';
      setTimeout(() => {
        btnCopyLink.textContent = '복사';
        btnCopyLink.style.background = 'rgba(255, 255, 255, 0.05)';
      }, 2000);

      // 2. 카카오톡 앱 설치 여부 감지 (블러 및 포커스 체크 기법)
      let hasBlur = false;
      
      const checkBlur = () => {
        hasBlur = true;
        hideCustomAlert(); // 앱이 실행되는 순간 팝업이 떠있다면 즉시 숨김
      };
      
      const checkVisibility = () => {
        if (document.hidden) {
          hasBlur = true;
          hideCustomAlert(); // 포커스가 숨겨지면 즉시 팝업 숨김
        }
      };

      window.addEventListener('blur', checkBlur);
      window.addEventListener('visibilitychange', checkVisibility);

      // 카카오톡 앱 실행 시도
      window.location.href = 'kakaotalk://';

      // 4.5초 대기하여 사용자가 브라우저의 '열기' 확인 창을 누를 수 있는 시간 제공
      setTimeout(() => {
        window.removeEventListener('blur', checkBlur);
        window.removeEventListener('visibilitychange', checkVisibility);
        
        // 카카오톡 앱이 정상 실행(블러 발생)되었거나, 실행창이 활성화(포커스 아웃) 상태라면 절대 팝업을 띄우지 않습니다.
        if (!hasBlur && document.hasFocus()) {
          showCustomAlert('앱을 구동할 수 없으니<br>다른 메신저로 전송하세요.');
        }
      }, 4500);

    }).catch(err => {
      showCustomAlert('복사에 실패했습니다. 주소를 수동으로 복사해 주세요.');
    });
  });

  // 기기 공유 기능 (Web Share API)
  btnNativeShare.addEventListener('click', () => {
    if (navigator.share) {
      navigator.share({
        title: 'OneClick 원격 지원 요청',
        text: '원격 지원 화면 공유 승인 링크입니다. 클릭 후 화면 공유를 승인해주세요.',
        url: clientUrl
      }).catch(err => console.log('공유 실패:', err));
    } else {
      copyToClipboard(clientUrl).then(() => {
        showCustomAlert('링크가 복사되었습니다. 상대방에게 전달해 주세요.');
      }).catch(err => {
        showCustomAlert('복사에 실패했습니다. 주소를 수동으로 복사해 주세요.');
      });
    }
  });

  // 연결 종료 버튼 클릭
  btnTerminate.addEventListener('click', () => {
    if (confirm('원격 지원 세션을 종료하시겠습니까?')) {
      window.location.reload();
    }
  });

  // 상대방이 룸에 참여했을 때 알림 수신
  socket.on('user-joined', ({ role: joinedRole }) => {
    if (joinedRole === 'client') {
      appendSystemMessage('상대방이 원격 요청을 열었습니다. 화면 승인 대기 중...');
      
      // UI를 제어판으로 전환
      setupCard.style.display = 'none';
      remoteControlBoard.style.display = 'grid';
      document.getElementById('connection-status-nav').style.display = 'inline-flex';
      document.getElementById('status-text-nav').textContent = '승인 대기 중';
      
      // WebRTC 커넥션 초기화
      setupWebRTCConnection();

      // 내가 접속했음을 클라이언트에 알림
      socket.emit('helper-presence', { roomId });
    }
  });

  // 클라이언트가 이미 접속해 대기중임을 알림 수신
  socket.on('client-presence', () => {
    appendSystemMessage('상대방이 원격 요청을 열어두고 대기 중입니다. 화면 승인 대기 중...');
    
    // UI를 제어판으로 전환
    setupCard.style.display = 'none';
    remoteControlBoard.style.display = 'grid';
    document.getElementById('connection-status-nav').style.display = 'inline-flex';
    document.getElementById('status-text-nav').textContent = '승인 대기 중';
    
    // WebRTC 커넥션 초기화
    setupWebRTCConnection();
  });

  // WebRTC 시그널링 수신
  socket.on('webrtc-offer', async (offer) => {
    try {
      appendSystemMessage('화면 전송 신호를 수신하는 중...');
      await peerConnection.setRemoteDescription(new RTCSessionDescription(offer));
      const answer = await peerConnection.createAnswer();
      await peerConnection.setLocalDescription(answer);
      
      socket.emit('webrtc-answer', { roomId, answer });
    } catch (e) {
      console.error('Offer 처리 에러:', e);
    }
  });

  socket.on('webrtc-candidate', async (candidate) => {
    try {
      if (candidate) {
        await peerConnection.addIceCandidate(new RTCIceCandidate(candidate));
      }
    } catch (e) {
      console.error('ICE Candidate 추가 에러:', e);
    }
  });

  // 상대방이 접속을 종료했을 때
  socket.on('user-disconnected', () => {
    appendSystemMessage('상대방과의 연결이 끊어졌습니다.');
    document.getElementById('remote-status-text').textContent = '원격 연결 끊어짐';
    document.getElementById('status-text-nav').textContent = '종료됨';
    document.getElementById('client-status-dot')?.classList.remove('active');
    setTimeout(() => {
      alert('상대방 기기의 연결이 종료되었습니다.');
      window.location.reload();
    }, 3000);
  });

  // 채팅 전송
  btnSendChat.addEventListener('click', sendChatMessage);
  chatInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') sendChatMessage();
  });

  function sendChatMessage() {
    const text = chatInput.value.trim();
    if (!text) return;
    
    socket.emit('pointer-event', { roomId, event: { type: 'chat', text } });
    appendChatMessage('나', text, 'sent');
    chatInput.value = '';
  }

  // 상대방 화면 클릭 제어 및 가이드 포인터 전송
  remoteVideo.addEventListener('mousedown', (e) => {
    if (!remoteVideo.srcObject) return; // 비디오 스트림이 없으면 클릭 패스

    const rect = remoteVideo.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const clickY = e.clientY - rect.top;

    const videoWidth = remoteVideo.videoWidth;
    const videoHeight = remoteVideo.videoHeight;

    if (!videoWidth || !videoHeight) return;

    // 비디오 비율 계산하여 Pillarbox/Letterbox 배제하고 실제 화면 좌표 비율 계산
    const containerRatio = rect.width / rect.height;
    const videoRatio = videoWidth / videoHeight;
    
    let actualWidth, actualHeight;
    let offsetX = 0;
    let offsetY = 0;

    if (containerRatio > videoRatio) {
      // 좌우에 검은 여백이 있는 경우 (Pillarbox)
      actualHeight = rect.height;
      actualWidth = rect.height * videoRatio;
      offsetX = (rect.width - actualWidth) / 2;
    } else {
      // 상하에 검은 여백이 있는 경우 (Letterbox)
      actualWidth = rect.width;
      actualHeight = rect.width / videoRatio;
      offsetY = (rect.height - actualHeight) / 2;
    }

    const xInVideo = clickX - offsetX;
    const yInVideo = clickY - offsetY;

    // 실제 화면 내부 영역 클릭 확인
    if (xInVideo >= 0 && xInVideo <= actualWidth && yInVideo >= 0 && yInVideo <= actualHeight) {
      const xRatio = xInVideo / actualWidth;
      const yRatio = yInVideo / actualHeight;

      // 클릭 가이드 전송
      socket.emit('pointer-event', {
        roomId,
        event: {
          type: 'click',
          x: xRatio,
          y: yRatio
        }
      });

      // 요청자 본인 화면에도 클릭 이펙트 임시 렌더링
      showLocalClickFeedback(e.clientX - rect.left + rect.left, e.clientY - rect.top + rect.top);
    }
  });

  // 로컬 클릭 파동 표시
  function showLocalClickFeedback(x, y) {
    const screenContainer = document.querySelector('.screen-container');
    const rect = screenContainer.getBoundingClientRect();
    
    const posX = x - (rect.left - window.scrollX);
    const posY = y - (rect.top - window.scrollY);

    const ripple = document.createElement('div');
    ripple.className = 'guide-ripple';
    ripple.style.left = `${posX}px`;
    ripple.style.top = `${posY}px`;
    screenContainer.appendChild(ripple);

    setTimeout(() => {
      ripple.remove();
    }, 1000);
  }

  // WebRTC 초기 접속 셋업
  function setupWebRTCConnection() {
    peerConnection = new RTCPeerConnection(peerConfiguration);

    // 원격 비디오 스트림 수신 시 비디오에 할당
    peerConnection.ontrack = (event) => {
      console.log('원격 스트림 수신 성공!');
      remoteVideo.srcObject = event.streams[0];
      document.getElementById('remote-status-text').textContent = '실시간 원격 스트림 수신 중';
      document.getElementById('status-text-nav').textContent = '지원 진행 중';
      appendSystemMessage('상대방 기기의 실시간 화면이 연결되었습니다.');
    };

    peerConnection.onicecandidate = (event) => {
      if (event.candidate) {
        socket.emit('webrtc-candidate', { roomId, candidate: event.candidate });
      }
    };
  }

  function appendSystemMessage(msg) {
    const div = document.createElement('div');
    div.className = 'chat-msg system';
    div.textContent = msg;
    chatBox.appendChild(div);
    chatBox.scrollTop = chatBox.scrollHeight;
  }

  function appendChatMessage(sender, text, type) {
    const div = document.createElement('div');
    div.className = `chat-msg ${type}`;
    div.innerHTML = `<strong>${sender}:</strong> ${text}`;
    chatBox.appendChild(div);
    chatBox.scrollTop = chatBox.scrollHeight;
  }
}

// ==========================================
// 2. 상대방 (Client) 로직
// ==========================================
function initClient() {
  const btnShareScreen = document.getElementById('btn-share-screen');
  const btnStopShare = document.getElementById('btn-stop-share');
  const statusDot = document.getElementById('client-status-dot');
  const statusText = document.getElementById('client-status-text');
  const actionButtonArea = document.getElementById('action-button-area');
  const activeShareInfo = document.getElementById('active-share-info');
  const instructionsCard = document.getElementById('client-instructions-card');
  const shareActionTip = document.getElementById('share-action-tip');

  // 채팅 요소
  const chatInput = document.getElementById('client-chat-input');
  const btnSendChat = document.getElementById('btn-client-send-chat');
  const chatBox = document.getElementById('client-chat-box');

  // 보안 연결(HTTPS) 환경 여부 체크 (WebRTC는 HTTPS 혹은 localhost 필수)
  const isInsecureContext = window.location.protocol !== 'https:' && 
                            window.location.hostname !== 'localhost' && 
                            window.location.hostname !== '127.0.0.1';

  if (isInsecureContext) {
    const insecureContextCard = document.getElementById('insecure-context-card');
    statusDot.style.backgroundColor = '#f59e0b'; // 경고 황색
    statusText.textContent = '보안 연결(HTTPS)이 필요합니다.';
    actionButtonArea.style.display = 'none';
    instructionsCard.style.display = 'none';
    insecureContextCard.style.display = 'block';
    return;
  }

  // 카카오톡 인앱 브라우저 체크 및 강제 전환 시도
  const userAgent = navigator.userAgent.toLowerCase();
  const isKakao = userAgent.includes('kakaotalk');

  if (isKakao) {
    // 카카오톡 외부 브라우저 호출 scheme 실행
    window.location.href = 'kakaotalk://web/openExternal?url=' + encodeURIComponent(window.location.href);
  }

  // 화면 공유 지원 여부 체크
  const isScreenShareSupported = navigator.mediaDevices && (typeof navigator.mediaDevices.getDisplayMedia === 'function');

  if (!isScreenShareSupported) {
    const unsupportedBrowserCard = document.getElementById('unsupported-browser-card');
    const btnCopyClientUrl = document.getElementById('btn-copy-client-url');

    // 상태 UI 변경
    statusDot.style.backgroundColor = '#ef4444'; // 빨간색
    statusText.textContent = '모바일 화면 공유 미지원';
    
    // 버튼 및 이용 방법 카드 숨김
    actionButtonArea.style.display = 'none';
    instructionsCard.style.display = 'none';
    
    // 미지원 카드 표시
    unsupportedBrowserCard.style.display = 'block';

    // 주소 복사 버튼 리스너
    btnCopyClientUrl.addEventListener('click', () => {
      copyToClipboard(window.location.href).then(() => {
        btnCopyClientUrl.textContent = '복사 완료!';
        btnCopyClientUrl.style.background = 'var(--text-success)';
        setTimeout(() => {
          btnCopyClientUrl.textContent = '주소 복사하기';
          btnCopyClientUrl.style.background = ''; // 기존 CSS 리셋
        }, 2000);
      }).catch(err => {
        alert('주소 복사에 실패했습니다. 브라우저 주소창에서 링크를 직접 복사해 주세요.');
      });
    });

    // 지원되지 않으므로 소켓 룸 입장 등 이후 로직 차단
    return;
  }

  // 소켓 룸 입장
  socket.emit('join-room', { roomId, role: 'client' });
  statusDot.classList.add('active');
  statusDot.style.backgroundColor = '#fbbf24'; // 대기중 상태 황색
  statusText.textContent = '연결 승인을 기다리고 있습니다.';

  // 도우미 연결 활성화 함수
  function activateHelperConnected() {
    statusDot.style.backgroundColor = 'var(--text-success)';
    statusText.textContent = '도우미가 연결되었습니다. 화면 공유를 활성화할 수 있습니다.';
    btnShareScreen.removeAttribute('disabled');
    shareActionTip.textContent = '도우미가 접속했습니다. 아래 버튼을 눌러 승인해 주세요.';
    appendSystemMessage('도우미가 원격 세션에 들어왔습니다.');
  }

  // 도우미가 룸에 입장하면 버튼을 활성화
  socket.on('user-joined', ({ role: joinedRole }) => {
    if (joinedRole === 'helper') {
      activateHelperConnected();
      // 내가 접속해 대기중임을 도우미에게 알림
      socket.emit('client-presence', { roomId });
    }
  });

  // 이미 접속해 대기중이던 도우미로부터의 신호 수신
  socket.on('helper-presence', () => {
    activateHelperConnected();
  });

  // WebRTC 시그널링 수신
  socket.on('webrtc-answer', async (answer) => {
    try {
      await peerConnection.setRemoteDescription(new RTCSessionDescription(answer));
    } catch (e) {
      console.error('Answer 처리 에러:', e);
    }
  });

  socket.on('webrtc-candidate', async (candidate) => {
    try {
      if (candidate) {
        await peerConnection.addIceCandidate(new RTCIceCandidate(candidate));
      }
    } catch (e) {
      console.error('ICE Candidate 추가 에러:', e);
    }
  });

  // 상대방이 접속을 종료했을 때
  socket.on('user-disconnected', () => {
    stopScreenSharing();
    alert('도우미가 세션을 종료했습니다.');
    window.close();
  });

  // 화면 공유 승인 버튼 클릭
  btnShareScreen.addEventListener('click', async () => {
    try {
      // 화면 캡쳐 API 호출
      localStream = await navigator.mediaDevices.getDisplayMedia({
        video: {
          cursor: "always",
          frameRate: { ideal: 30 },
          displaySurface: "monitor"
        },
        audio: false
      });

      // 스트림 트랙 추출
      peerConnection = new RTCPeerConnection(peerConfiguration);
      localStream.getTracks().forEach(track => {
        peerConnection.addTrack(track, localStream);
      });

      peerConnection.onicecandidate = (event) => {
        if (event.candidate) {
          socket.emit('webrtc-candidate', { roomId, candidate: event.candidate });
        }
      };

      // Offer 생성 및 전송
      const offer = await peerConnection.createOffer();
      await peerConnection.setLocalDescription(offer);
      socket.emit('webrtc-offer', { roomId, offer });

      // 화면공유가 중단되었을 때 처리
      localStream.getVideoTracks()[0].onended = () => {
        stopScreenSharing();
      };

      // UI 전환
      actionButtonArea.style.display = 'none';
      instructionsCard.style.display = 'none';
      activeShareInfo.style.display = 'block';
      statusText.textContent = '원격 지원 화면 공유 중';
      appendSystemMessage('화면 전송을 개시했습니다.');

    } catch (err) {
      console.error('화면 공유 실패:', err);
      alert('화면 공유 승인이 취소되었거나 브라우저에서 권한을 거부했습니다.');
    }
  });

  // 화면 공유 중지 버튼 클릭
  btnStopShare.addEventListener('click', () => {
    stopScreenSharing();
    window.location.reload();
  });

  // 실시간 포인터 및 클릭 가이드 수신
  socket.on('pointer-event', (event) => {
    if (event.type === 'click') {
      renderPointerGuide(event.x, event.y);
    } else if (event.type === 'chat') {
      appendChatMessage('도우미', event.text, 'received');
    }
  });

  // 채팅 전송
  btnSendChat.addEventListener('click', sendClientChat);
  chatInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') sendClientChat();
  });

  function sendClientChat() {
    const text = chatInput.value.trim();
    if (!text) return;
    
    socket.emit('pointer-event', { roomId, event: { type: 'chat', text } });
    appendChatMessage('나', text, 'sent');
    chatInput.value = '';
  }

  // 상대방 화면의 비율 좌표를 바탕으로 가이드 포인터 렌더링
  function renderPointerGuide(xRatio, yRatio) {
    const overlay = document.getElementById('client-pointer-overlay');
    
    // 클라이언트의 전체 뷰포트 크기 기준 픽셀 좌표 계산
    const posX = xRatio * window.innerWidth;
    const posY = yRatio * window.innerHeight;

    // 1. 클릭 가이드 리플(파동) 애니메이션 생성
    const ripple = document.createElement('div');
    ripple.className = 'guide-ripple';
    ripple.style.left = `${posX}px`;
    ripple.style.top = `${posY}px`;
    overlay.appendChild(ripple);
    
    setTimeout(() => {
      ripple.remove();
    }, 1000);

    // 2. 고정 가이드 핑 포인터 표시
    let pointer = document.getElementById('active-guide-pointer');
    if (!pointer) {
      pointer = document.createElement('div');
      pointer.id = 'active-guide-pointer';
      pointer.className = 'guide-pointer';
      overlay.appendChild(pointer);
    }
    pointer.style.left = `${posX}px`;
    pointer.style.top = `${posY}px`;
    pointer.style.display = 'block';

    // 3초간 추가 지시 클릭이 없으면 포인터 숨김
    clearTimeout(pointerTimeout);
    pointerTimeout = setTimeout(() => {
      pointer.style.display = 'none';
    }, 3500);
  }

  function stopScreenSharing() {
    if (localStream) {
      localStream.getTracks().forEach(track => track.stop());
      localStream = null;
    }
    if (peerConnection) {
      peerConnection.close();
      peerConnection = null;
    }
    appendSystemMessage('화면 공유가 종료되었습니다.');
  }

  function appendSystemMessage(msg) {
    const div = document.createElement('div');
    div.className = 'chat-msg system';
    div.textContent = msg;
    chatBox.appendChild(div);
    chatBox.scrollTop = chatBox.scrollHeight;
  }

  function appendChatMessage(sender, text, type) {
    const div = document.createElement('div');
    div.className = `chat-msg ${type}`;
    div.innerHTML = `<strong>${sender}:</strong> ${text}`;
    chatBox.appendChild(div);
    chatBox.scrollTop = chatBox.scrollHeight;
  }
}
