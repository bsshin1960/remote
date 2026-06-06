const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = socketIo(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"]
  }
});

// public 폴더의 정적 파일 서비스
app.use(express.static(path.join(__dirname, 'public')));

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// 소켓 연결 관리
io.on('connection', (socket) => {
  console.log('사용자 연결됨:', socket.id);

  // 특정 룸 접속
  socket.on('join-room', ({ roomId, role }) => {
    socket.join(roomId);
    console.log(`소켓 ${socket.id}가 방 ${roomId}에 ${role} 역할로 접속함`);
    
    // 방에 있는 다른 참여자에게 접속 알림
    socket.to(roomId).emit('user-joined', { socketId: socket.id, role });
  });

  // 헬퍼가 이미 방에 대기중임을 알리는 핸드셰이크 릴레이
  socket.on('helper-presence', ({ roomId }) => {
    socket.to(roomId).emit('helper-presence');
  });

  // 클라이언트가 이미 방에 대기중임을 알리는 핸드셰이크 릴레이
  socket.on('client-presence', ({ roomId }) => {
    socket.to(roomId).emit('client-presence');
  });

  // WebRTC 시그널링 relay
  socket.on('webrtc-offer', ({ roomId, offer }) => {
    socket.to(roomId).emit('webrtc-offer', offer);
  });

  socket.on('webrtc-answer', ({ roomId, answer }) => {
    socket.to(roomId).emit('webrtc-answer', answer);
  });

  socket.on('webrtc-candidate', ({ roomId, candidate }) => {
    socket.to(roomId).emit('webrtc-candidate', candidate);
  });

  // 포인터 및 클릭 가이드 좌표 전송
  socket.on('pointer-event', ({ roomId, event }) => {
    socket.to(roomId).emit('pointer-event', event);
  });

  // 세션 종료 알림
  socket.on('disconnecting', () => {
    const rooms = Array.from(socket.rooms);
    rooms.forEach(roomId => {
      if (roomId !== socket.id) {
        socket.to(roomId).emit('user-disconnected', { socketId: socket.id });
      }
    });
  });

  socket.on('disconnect', () => {
    console.log('사용자 연결 해제됨:', socket.id);
  });
});

const PORT = process.env.PORT || 5000;
server.listen(PORT, '0.0.0.0', () => {
  console.log(`서버가 포트 ${PORT}에서 작동 중입니다. http://localhost:${PORT}`);
});
