// popup.js

document.addEventListener("DOMContentLoaded", () => {
    const byeCatCheckbox     = document.getElementById("byeCat");
    const soundCheckbox      = document.getElementById("enableSound");
    const proModeCheckbox    = document.getElementById("proMode");
    const volumeSlider       = document.getElementById("volumeSlider");
    // 필요하다면 fasterMode 체크박스도 추가 가능
  
    // 1) 스토리지에서 불러오기 (content.js와 같은 키)
    chrome.storage.sync.get(
      ["isByeCatEnabled", "isSoundEnabled", "isProModeEnabled", "volume"], 
      (items) => {
        // ByeCat
        if (items.isByeCatEnabled !== undefined) {
          byeCatCheckbox.checked = items.isByeCatEnabled;
        }
        // Sound
        if (items.isSoundEnabled !== undefined) {
          soundCheckbox.checked = items.isSoundEnabled;
        }
        // Pro Mode
        if (items.isProModeEnabled !== undefined) {
          proModeCheckbox.checked = items.isProModeEnabled;
        }
        // Volume
        if (items.volume !== undefined) {
          volumeSlider.value = items.volume;
        }
      }
    );
  
    // Content Script는 페이지 로드 시 설정을 읽으므로 변경 후 페이지 새로고침이 필요합니다.
    // 2) 체크박스 변경 → chrome.storage.sync.set
    byeCatCheckbox.addEventListener("change", () => {
      chrome.storage.sync.set({ isByeCatEnabled: byeCatCheckbox.checked });
    });
  
    soundCheckbox.addEventListener("change", () => {
      chrome.storage.sync.set({ isSoundEnabled: soundCheckbox.checked });
    });
  
    proModeCheckbox.addEventListener("change", () => {
      chrome.storage.sync.set({ isProModeEnabled: proModeCheckbox.checked });
    });

    // 볼륨 슬라이더 변경 시 저장
    volumeSlider.addEventListener("input", () => {
      const val = parseFloat(volumeSlider.value);
      chrome.storage.sync.set({ volume: val });
    });
  
    // (추가) Faster Mode도 같은 식으로 만드시면 됩니다.
  });
