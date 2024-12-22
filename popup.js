// popup.js

document.addEventListener("DOMContentLoaded", () => {
    const byeCatCheckbox     = document.getElementById("byeCat");
    const soundCheckbox      = document.getElementById("enableSound");
    const proModeCheckbox    = document.getElementById("proMode");
    // 필요하다면 fasterMode 체크박스도 추가 가능
  
    // 1) 스토리지에서 불러오기 (content.js와 같은 키)
    chrome.storage.sync.get(
      ["isByeCatEnabled", "isSoundEnabled", "isProModeEnabled"], 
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
      }
    );
  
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
  
    // (추가) Faster Mode도 같은 식으로 만드시면 됩니다.
  });
  