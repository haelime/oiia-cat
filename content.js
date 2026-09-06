// content.js

// 스크롤 멈춤 타이머 ID
let scrollTimeoutId = null;
let isScrolling = false;

// 기본 스크롤 멈춤 감지 시간
let scrollDelay = 50;

// 리소스 URL (예시는 images, sounds 폴더에 있다고 가정)
const normalVideoSrc = chrome.runtime.getURL("images/oiia.webm");
const fastVideoSrc   = chrome.runtime.getURL("images/fastoiia.webm");
const stopGifSrc     = chrome.runtime.getURL("images/shibal.gif");
const normalAudioSrc = chrome.runtime.getURL("sounds/oiia.mp3");
const fastAudioSrc   = chrome.runtime.getURL("sounds/fastoiia.mp3");

// (A) 초기 상태값
let isByeCatEnabled  = true;  // 고양이 표시/숨김
let isSoundEnabled   = false; // 소리 사용 여부
let isProModeEnabled = false; // Pro Mode(빠른 영상·오디오 사용)

let volume = 1.0; // 볼륨

// (B) 컨테이너(영상·GIF) 생성
const container = document.createElement("div");
container.style.position = "fixed";
container.style.bottom = "20px";
container.style.right = "20px";
container.style.zIndex = "999999";
container.style.pointerEvents = "none";

// <video>
const myVideo = document.createElement("video");
myVideo.muted = true;      // 자동재생 위해 muted
myVideo.autoplay = true;
myVideo.loop = true;
myVideo.playsInline = true;
myVideo.style.width = "500px";
myVideo.style.backgroundColor = "transparent";
myVideo.style.display = "block";
myVideo.style.pointerEvents = "none";

// <source> (초기: 일반 영상)
const sourceElement = document.createElement("source");
sourceElement.src = normalVideoSrc;
sourceElement.type = "video/webm";

myVideo.appendChild(sourceElement);

// <img> (Stop GIF)
const stopGif = document.createElement("img");
stopGif.src = stopGifSrc;
stopGif.style.width = "500px";
stopGif.style.display = "none";
stopGif.style.pointerEvents = "none";

// (C) 오디오 2종
const normalAudio = new Audio(normalAudioSrc);
normalAudio.loop = true;
normalAudio.volume = 1.0;

const fastAudio = new Audio(fastAudioSrc);
fastAudio.loop = true;
fastAudio.volume = 1.0;

// 컨테이너에 추가
container.appendChild(myVideo);
container.appendChild(stopGif);
document.body.appendChild(container);

// ----------------------------------------------------------------
// (D) 스토리지에서 기존 설정 불러오기
// ----------------------------------------------------------------
if (chrome.storage && chrome.storage.sync) {
  chrome.storage.sync.get(
    ["isByeCatEnabled", "isSoundEnabled", "isProModeEnabled", "volume"],
    (items) => {
      // 각각 undefined가 아니면 적용
      if (items.isByeCatEnabled !== undefined) {
        isByeCatEnabled = items.isByeCatEnabled;
      }
      if (items.isSoundEnabled !== undefined) {
        isSoundEnabled = items.isSoundEnabled;
        // 오디오 음소거 해제/설정
        normalAudio.muted = !isSoundEnabled;
        fastAudio.muted = !isSoundEnabled;
      }
      if (items.isProModeEnabled !== undefined) {
        isProModeEnabled = items.isProModeEnabled;
        applyProMode(isProModeEnabled); // 아래 정의된 함수 사용
      }

      if (items.volume !== undefined) {
        const currentVolume = parseFloat(items.volume);
        normalAudio.volume = currentVolume;
        fastAudio.volume = currentVolume;
      }

      // Bye Cat이 켜져 있으면 초기 재생도 막음
      if (isByeCatEnabled) {
        myVideo.remove();

        normalAudio.pause();
        normalAudio.currentTime = 0;
        fastAudio.pause();
        fastAudio.currentTime = 0;
      }
    }
  );
}

// ----------------------------------------------------------------
// (E) Pro Mode 적용 함수
// ----------------------------------------------------------------
function applyProMode(enabled) {
  if (enabled) {
    // 빠른 영상 로드
    sourceElement.src = fastVideoSrc;
    myVideo.load();

    // 빠른 오디오 재생 준비
    normalAudio.pause();
    normalAudio.currentTime = 0;
    fastAudio.currentTime = 0;
    if (isSoundEnabled) {
      fastAudio.play().catch((err) => console.warn("Fast audio play failed:", err));
    }
  } else {
    // 기본 영상
    sourceElement.src = normalVideoSrc;
    myVideo.load();

    // 기본 오디오 재생 준비
    fastAudio.pause();
    fastAudio.currentTime = 0;
    normalAudio.currentTime = 0;
    if (isSoundEnabled) {
      normalAudio.play().catch((err) => console.warn("Normal audio play failed:", err));
    }
  }
}

// ----------------------------------------------------------------
// (F) 스크롤 이벤트 핸들러
// ----------------------------------------------------------------
function onScroll() {
  // ByeCat이 켜져 있으면 고양이(영상) & 사운드 안 보이게
  if (isByeCatEnabled) {
    myVideo.style.display = "none";
    stopGif.style.display = "none";
    myVideo.pause();
    return;
  }

  if (!isScrolling) {
    // 비디오 보이기
    myVideo.style.display = "block";
    stopGif.style.display = "none";

    // 비디오 재생
    myVideo.play().catch((err) => console.warn("Video play failed:", err));

    // 사운드 재생 (Pro Mode에 따라 분기)
    if (isSoundEnabled) {
      if (isProModeEnabled) {
        fastAudio.currentTime = 0;
        fastAudio.play().catch((err) => console.warn("Fast audio fail:", err));
      } else {
        normalAudio.currentTime = 0;
        normalAudio.play().catch((err) => console.warn("Normal audio fail:", err));
      }
    }

    isScrolling = true;
  }

  // 마지막 scroll 이벤트를 기준으로 정지 시점을 늦춰, 연속 입력 중 재생이 끊기지 않게 합니다.
  if (scrollTimeoutId) {
    clearTimeout(scrollTimeoutId);
  }

  // 스크롤 멈춘 뒤 scrollDelay ms 후 정지
  scrollTimeoutId = setTimeout(() => {
    myVideo.pause();
    myVideo.style.display = "none";

    if (isSoundEnabled) {
      if (isProModeEnabled) {
        fastAudio.pause();
        fastAudio.currentTime = 0;
      } else {
        normalAudio.pause();
        normalAudio.currentTime = 0;
      }
    }

    stopGif.style.display = "block";
    isScrolling = false;
  }, scrollDelay);
}

window.addEventListener("scroll", onScroll);

// ----------------------------------------------------------------
// (G) 아이콘 클릭 → content.js 설정창 열기 (선택사항)
// ----------------------------------------------------------------
// ※ 만약 Manifest V3에서 "default_popup": "popup.html"을 쓰고 있다면,
//   이 이벤트는 트리거되지 않습니다. (둘 중 하나만 사용)
//
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === "toggleSettings") {
    // content.js 내부 설정창을 열거나 닫는 로직이 있다면 여기서 처리
    // 예) settingsContainer.style.display = (none→block)
  }
});
