// content.js
let scrollTimeout = null;  // 스크롤 멈춤 감지용 타이머
let isScrolling = false;

// 확장 프로그램 내부 리소스 URL
const videoSrc = chrome.runtime.getURL("images/oiia.webm");
const stopGifSrc = chrome.runtime.getURL("images/shibal.gif");
const audioSrc = chrome.runtime.getURL("sounds/oiia.mp3");

// ----- (1) 컨테이너 생성 -----
const container = document.createElement("div");
container.style.position = "fixed";
container.style.bottom = "20px";
container.style.right = "20px";
container.style.zIndex = "999999";
container.style.pointerEvents = "none"; 
// pointer-events: none → 사용자 클릭/스크롤 방해 최소화

// ----- (2) <video> 요소 생성 (투명 WebM) -----
const myVideo = document.createElement("video");

// 자동재생을 위한 속성들
myVideo.muted = true;         // 소리가 필요 없으므로 muted 필수
myVideo.autoplay = true;      // 자동재생 시도
myVideo.loop = true;          // 스크롤 재개 시 다시 처음부터 재생
myVideo.playsInline = true;   // 모바일 브라우저에서 전체화면 전환 방지

// 동영상 소스
const sourceElement = document.createElement("source");
sourceElement.src = videoSrc;
sourceElement.type = "video/webm";
myVideo.appendChild(sourceElement);

// 스타일
myVideo.style.width = "500px";
myVideo.style.height = "auto";
myVideo.style.backgroundColor = "transparent";
myVideo.style.display = "block";
myVideo.style.pointerEvents = "none";

// ----- (3) <img> stop.gif 요소 생성 -----
const stopGif = document.createElement("img");
stopGif.src = stopGifSrc;
stopGif.style.width = "500px";
stopGif.style.height = "auto";
stopGif.style.display = "none"; // 초기에는 보이지 않도록
stopGif.style.pointerEvents = "none";

// ----- (4) 오디오 객체 생성 (oiia.mp3) -----
const scrollAudio = new Audio(audioSrc);
// 필요하다면 볼륨 조절, 반복 재생 설정:
scrollAudio.volume = 1.0;  // 0.0 ~ 1.0
scrollAudio.loop = true;   // 스크롤 중에는 반복 재생

// 컨테이너에 video / gif 추가
container.appendChild(myVideo);
container.appendChild(stopGif);
document.body.appendChild(container);

// ----- (5) 스크롤 이벤트 핸들러 -----
function onScroll() {
  // 스크롤 이벤트가 발생한 시점에, 아직 재생 중이 아니라면 비디오 & 오디오 재생
  if (!isScrolling) {
    // 비디오 보이기
    myVideo.style.display = "block";
    // GIF 숨기기
    stopGif.style.display = "none";
    
    // 동영상 재생 시도
    myVideo.play().catch((err) => {
      console.warn("Video play failed:", err);
    });
    
    // 오디오 재생 시도
    scrollAudio.currentTime = 0; // 매번 처음부터 재생하고 싶다면
    scrollAudio.play().catch((err) => {
      console.warn("Audio play failed:", err);
      // 오디오 정책으로 인해 에러가 날 수 있음
      // 필요한 경우 사용자에게 클릭 등을 유도해야 할 수도 있습니다.
    });

    // 스크롤 중 상태
    isScrolling = true;
  }

  // 기존 타이머 해제
  if (scrollTimeout) {
    clearTimeout(scrollTimeout);
  }

  // (6) 스크롤 멈춘 뒤 200ms 후에 video & audio 정지, GIF 표시
  scrollTimeout = setTimeout(() => {
    myVideo.pause();       // 현재 프레임에서 정지
    myVideo.style.display = "none";

    scrollAudio.pause();   // 오디오도 정지
    // 재시작 시 매번 처음부터 듣고 싶다면:
    scrollAudio.currentTime = 0;
    
    // GIF 표시
    stopGif.style.display = "block";
    
    // 스크롤 중 상태 해제
    isScrolling = false;
  }, 50);
}

// (7) 스크롤 이벤트 리스너 등록
window.addEventListener("scroll", onScroll);
