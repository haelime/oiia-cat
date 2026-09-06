# Oiia Cat

웹페이지를 스크롤하면 화면 오른쪽 아래에서 고양이 영상과 사운드가 재생되는 Chrome 확장 프로그램입니다. JavaScript와 Manifest V3로 구현했으며 별도 빌드 도구를 사용하지 않습니다.

[포트폴리오](https://haelime.github.io/posts/oiia-cat/) / [시연 영상](https://www.youtube.com/watch?v=CGRs4KDBpTY)

## 실행하기

1. 저장소를 clone하거나 ZIP을 받아 압축을 풉니다.
2. Chrome에서 `chrome://extensions`를 열고 개발자 모드를 켭니다.
3. **압축해제된 확장 프로그램을 로드합니다**를 눌러 `manifest.json`이 있는 폴더를 선택합니다.
4. 확장 프로그램 팝업에서 `Bye Cat`을 해제한 뒤 일반 웹페이지를 새로고침하고 스크롤합니다.

Chrome 설정 페이지와 Chrome 웹 스토어 등 확장 프로그램 실행이 제한된 페이지에서는 동작하지 않습니다.

## 설정

| 항목 | 동작 |
| --- | --- |
| Bye Cat | 고양이 표시 중단 |
| Enable Sound | 스크롤에 맞춘 사운드 사용 |
| Pro Mode | 빠른 영상과 오디오 선택 |
| Volume | 오디오 볼륨 조절 |

현재 공개 버전은 `1.0.1`입니다. 팝업은 설정을 `chrome.storage.sync`에 저장하고 Content Script는 페이지 로드 시 읽으므로, 설정을 바꾼 뒤 해당 페이지를 새로고침해야 합니다. 브라우저의 autoplay 정책에 따라 오디오 재생이 차단될 수 있습니다.

## 핵심 코드

- [content.js](content.js): 스크롤 감지, 영상과 정지 이미지 전환, 오디오 재생 제어
- [popup.js](popup.js): 팝업 설정 저장과 초기값 로드
- [manifest.json](manifest.json): Content Script와 미디어 리소스 공개 범위 선언

스크롤 이벤트가 이어지는 동안 마지막 입력으로부터 50ms 뒤 실행할 타이머를 갱신합니다. 입력이 멈추면 영상을 숨기고 정지 이미지로 전환하며, 사운드의 재생 위치도 초기화합니다. 재생 중에는 `isScrolling`으로 중복 재생 요청을 막습니다.

## 확인 방법

Node.js가 있다면 저장소 루트에서 문법을 검사할 수 있습니다.

```sh
node --check content.js
node --check popup.js
node --check background.js
```

Chrome에서 스크롤 시작과 정지, 설정 변경 후 새로고침, 일반 모드와 Pro Mode 전환을 확인합니다. 문법 검사는 브라우저의 미디어 재생 동작까지 검증하지 않습니다.
