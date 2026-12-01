# 자기소개 웹앱 개발 인수인계 문서

> **새 대화에서 쓰는 법**: claude.ai 프로젝트 "자기소개 웹 앱 제작" 안에서 새 대화를 열고,
> 이 파일(프로젝트 문서에 있으면 생략 가능)과 `자기소개_웹앱_개발_기획서.docx`를 같이 올린 뒤
> "인수인계 문서 보고 **0번 현재 주간 과제**부터 이어서 하자"라고 말한다.
> 작업이 끝날 때마다 **8. 단계별 체크리스트**에 체크하고, 바뀐 결정은 **2. 결정 사항**에 추가한다.
> 오류가 나면 **10. 디버깅 기록**에 바로 적는다 (이번 주 제출물).
> 저장소의 `docs/handoff.md`에도 같은 내용을 보관한다. (Claude Code는 쓰지 않으므로 `CLAUDE.md` 복사는 하지 않음)

- 마지막 수정: 2026-12-01 (MVP 과제 — 3가지 결정 · 예산 알림 완료, DynamoDB 테이블 · IAM 역할 · 데이터 소스 · createPost · listPosts · getStats 리졸버와 테스트 완료, 글 4개 × 10 = exp 40 일치 확인. 프론트 `.env.local` · `queries.js` · `client.js` 완료(로컬에서 AppSync 연결 확인), S05 방명록 화면 로컬 확인 완료, CloudFront 배포 · MVP 캡처 완료, GitHub 커밋(`backend/` 원본 보관) 진행 중)
- 현재 진행 단계: **2단계 진행 중** (AppSync 백엔드 쪽) (1단계 중 S3 · CloudFront 수동 배포 완료 / 화면 뼈대 · GitHub Actions 남음)
- **기획서는 제출본 기준으로 고정**: 수업 규칙상 제출한 기획서 내용대로 구현해야 한다. 기획서와 다르게 만들어야 할 부분이 생기면 바로 사용자에게 알린다. 수정본 제출 기한(12주차 과제 마감)은 지났다 → **이제 기획서는 수정 불가**.

---

## 0. 현재 주간 과제: MVP 구현 및 디버깅 (2026-12-01 ~)

인수인계 체크리스트의 **2단계 + 3단계 일부**에 해당한다.

### 과제 원문

- 진행 사항
  1. DynamoDB에 방명록 테이블을 만들고 파티션 키 · 정렬 키를 설정한다.
  2. AppSync GraphQL API를 만들고 API 키를 발급한다.
  3. AppSync가 DynamoDB에 접근할 수 있도록 IAM 서비스 역할과 최소 권한 정책을 설정한다.
  4. GraphQL 스키마와 리졸버를 구현하고 글 저장 · 조회를 테스트한다.
  5. MVP 전체 기능을 동작시키며 발생하는 오류를 디버깅한다.
- 제출 과제물
  - MVP 화면 캡처 (주요 기능 동작 화면)
  - 디버깅 이력서 (발생한 오류, 원인 분석, 해결 과정을 정리한 기록) → **10. 디버깅 기록**에 모아서 정리

### 먼저 정할 것 3가지 → 결정 완료 (2026-12-01)

1. **Guestbook 테이블 키: B안** — 기본 테이블 파티션 키 `id` + 정렬 키 `createdAt`, GSI `byType`(`type` / `createdAt`)은 그대로
   - 과제 문구("파티션 키 · 정렬 키 설정")를 그대로 만족하고, 기획서에는 기본 테이블 키가 없어서 기획서와 어긋나지 않음
   - 단점: 기본 테이블에서 글 하나를 GetItem/DeleteItem 하려면 `id`와 `createdAt`이 둘 다 필요 → 지금 설계는 PutItem과 GSI Query만 쓰므로 영향 없음
2. **MVP 범위: 추천안**
   - 필수: 기능 2(방명록 작성 + 응원 EXP), 기능 3(방명록 조회) + S05 방명록 화면
   - 가능하면: 기능 1(프로젝트 목록 카드, 상세 모달은 간단히)
   - 다음 주로: 기능 4 요청 흐름 패널 화면(단, createPost 응답의 trace는 이번에 리졸버에 넣어 둠), 디자인 다듬기, GitHub Actions
3. **API Key 만료 기간: 30일** — 만들 때 만료일을 아래 메모에 적고, 만료 며칠 전에 AppSync 콘솔에서 만료일을 연장한다 (기존 키를 연장하면 키 값이 그대로라 다시 빌드할 필요 없음. 새 키를 만들면 `.env.local` 바꾸고 다시 빌드 · 배포)

### 진행 순서 (안)

0. ~~(지난주 남은 것) **AWS 예산 알림(Budgets)** 설정~~ → 완료 (2026-12-01)
1. DynamoDB: Guestbook(+ GSI `byType`), Stats(`{ id: "cheer", exp: 0 }` 넣기), (가능하면) Projects
2. IAM 서비스 역할 (아래 "최소 권한 정책 초안") — AppSync 콘솔이 자동으로 만들어 주는 역할은 **테이블 1개 기준**이라, createPost 트랜잭션(Guestbook + Stats)에는 권한이 모자랄 수 있음 → 직접 만든 역할을 데이터 소스에 연결
3. AppSync API 생성(API Key 인증) → 스키마 붙여 넣기 → 데이터 소스 연결
4. 리졸버: createPost(파이프라인 2개 함수) → listPosts → getStats → (가능하면) listProjects
5. AppSync 콘솔 **쿼리 편집기**로 테스트: 정상 저장, 201자 메시지 `ValidationError`, 목록 최신순, `nextToken`
6. 프론트: `.env.local`, `src/api/client.js`, 방명록 폼 + 목록 + 응원 게이지
7. `npm run build` → `aws s3 sync dist/ s3://버킷이름 --delete` → CloudFront 캐시 무효화 → CloudFront 주소에서 동작 확인
8. 캡처 + 디버깅 기록 정리
9. (최종 캡처 · 배포 전) 테스트 데이터 정리: Guestbook 테스트 글 삭제, Stats `exp`를 실제 글 수 × 10(또는 0)으로 맞추기 — 쿼리 편집기 테스트로 exp가 이미 올라가 있음 (2026-12-01 기준 글 4개 · exp 40)

### 최소 권한 정책 초안 (AppSync 데이터 소스용 IAM 역할)

- 역할 이름 예: `appsync-selfintro-dynamodb-role`, 신뢰 관계: `appsync.amazonaws.com`
- 데이터 소스 3개(Guestbook, Stats, Projects)가 이 역할 하나를 같이 써도 됨 (리소스별로 필요한 작업만 허용하므로 최소 권한)
- TransactWriteItems는 안에 든 작업(PutItem, UpdateItem)의 권한으로 검사된다.

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "GuestbookWrite",
      "Effect": "Allow",
      "Action": ["dynamodb:PutItem"],
      "Resource": "arn:aws:dynamodb:ap-northeast-2:계정ID:table/Guestbook"
    },
    {
      "Sid": "GuestbookList",
      "Effect": "Allow",
      "Action": ["dynamodb:Query"],
      "Resource": "arn:aws:dynamodb:ap-northeast-2:계정ID:table/Guestbook/index/byType"
    },
    {
      "Sid": "StatsReadWrite",
      "Effect": "Allow",
      "Action": ["dynamodb:GetItem", "dynamodb:UpdateItem"],
      "Resource": "arn:aws:dynamodb:ap-northeast-2:계정ID:table/Stats"
    },
    {
      "Sid": "ProjectsRead",
      "Effect": "Allow",
      "Action": ["dynamodb:Scan"],
      "Resource": "arn:aws:dynamodb:ap-northeast-2:계정ID:table/Projects"
    }
  ]
}
```

- 신뢰 정책:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Principal": { "Service": "appsync.amazonaws.com" },
      "Action": "sts:AssumeRole",
      "Condition": { "StringEquals": { "aws:SourceAccount": "계정ID" } }
    }
  ]
}
```

- `aws:SourceAccount` 조건: 내 계정의 AppSync만 이 역할을 쓸 수 있게 제한 (혼동된 대리자 방지). 데이터 소스 연결에서 오류가 나면 Condition을 빼 보고 디버깅 기록에 적는다.
- 정책 이름: `appsync-selfintro-dynamodb-policy` (고객 관리형 정책), 역할 생성 시 "사용자 지정 신뢰 정책"으로 만든다.
- 캡처할 화면: 역할의 **권한** 탭(정책 JSON), **신뢰 관계** 탭 → "최소 권한"을 보여 주는 근거

### 이번 주 캡처 목록 (제출용)

- [ ] DynamoDB Guestbook 테이블 **개요**(파티션 키 · 정렬 키) + **인덱스** 탭(GSI `byType`)
- [ ] AppSync API **설정**의 API 키 (키 값은 일부 가리기)
- [ ] IAM 역할 권한 정책 + 신뢰 관계
- [ ] AppSync 쿼리 편집기: createPost 성공 / `ValidationError` / listPosts 결과
- [x] DynamoDB **항목 탐색**: 새 글 + Stats `exp` 증가가 둘 다 보이는 화면
- [x] **MVP 화면**: CloudFront 주소에서 글 작성 → 목록 맨 위에 표시, "+10 EXP", (가능하면) LEVEL UP
- [ ] 디버깅 기록(10번)을 정리한 문서

### AWS 리소스 메모 (키는 절대 적지 않음)

```
S3 버킷 이름: self-intro-webapp-bhyo10
CloudFront 배포 ID: EQ4MRI5D061HA
CloudFront 도메인: https://d3v4y8q050hu80.cloudfront.net
AppSync API 이름 / URL: self-intro-api / (설정 > API 세부 정보의 GraphQL 엔드포인트)
AppSync API Key 만료일: 2026-12-31 (12월 넷째 주에 연장할 것)
IAM 역할 이름: appsync-selfintro-dynamodb-role
```

> AWS 콘솔 화면 구성은 바뀌었을 수 있으므로, 메뉴 이름이 다르면 사용자 화면을 기준으로 안내한다.

---

## 0-1. 지난 주간 과제 기록: AWS 환경구성 및 개발환경 구축 (2026-11-24 완료 · 제출)

인수인계 체크리스트의 **0단계 + 1단계 일부(S3 · CloudFront)**에 해당한다.

### 한 일

1. 개발환경: **VS Code 터미널 — GitHub — AWS** (Windows). Claude Code는 쓰지 않음
   - Git, Node.js 설치 확인 / AWS CLI v2 설치(AWS 공식 문서의 MSI)
   - IAM 사용자 `self-intro-dev` 생성, 정책 `AmazonS3FullAccess` + `CloudFrontFullAccess` (DynamoDB · AppSync 권한은 2단계에서 추가)
   - `aws configure` (리전 `ap-northeast-2`, 출력 `json`), `aws sts get-caller-identity`로 IAM 사용자 확인
2. GitHub 저장소 `self-intro-webapp` (Public) 생성
   - **1주차 소스 코드는 찾지 못해서** `npm create vite@latest frontend -- --template react`로 만든 기본 프로젝트로 시작 (찾으면 나중에 합침)
   - 루트 `.gitignore`: `node_modules/`, `dist/`, `.env`, `.env.*`, `*.csv`, `.aws/`
3. S3 버킷 생성 (서울, 퍼블릭 액세스 차단 4개 모두 켜짐, ACL 비활성화, 정적 웹사이트 호스팅 끔)
   - `npm run build` 후 `aws s3 sync dist/ s3://버킷이름`으로 업로드
4. CloudFront 배포 생성 (새 콘솔 마법사)
   - 종량제, Single website or app, 원본 Amazon S3 + **"권장 원본 설정 사용"** → OAC 자동 생성, 버킷 정책 자동 적용
   - WAF 사용 안 함, 기본 루트 객체 `index.html` 확인
5. 확인 완료: CloudFront 주소 접속 성공 / S3 직접 주소 `AccessDenied`

### 제출 과제물 (모두 캡처 완료)

- [x] 개발환경 구성 캡처: **VS Code 터미널**에서 `git --version` · `node -v` · `aws sts get-caller-identity` · `git remote -v` + GitHub 저장소 페이지 + IAM 사용자 권한 탭
- [x] CloudFront 배포 URL
- [x] S3 퍼블릭 액세스 차단 설정 화면 (4개 모두 켜짐)
- [x] CloudFront 원본 설정의 OAC 화면
- [x] S3 버킷 정책 화면 (CloudFront 서비스 주체 + 배포 ARN 조건)
- [x] (권장) CloudFront 접속 성공 화면 / S3 직접 접속 AccessDenied 화면
- 제출 시 "1주차 코드 대신 Vite + React 프로젝트로 저장소를 구성함"이라고 적어 두기

---

## 1. 프로젝트 한눈에 보기

| 항목         | 내용                                                                                         |
| ------------ | -------------------------------------------------------------------------------------------- |
| 무엇         | 채용 담당자 · 면접관에게 보여줄 포트폴리오(자기소개) 웹사이트                                |
| 수업         | 클라우드데이터베이스 과제 (AWS: S3, CloudFront, AppSync, DynamoDB 사용)                      |
| 한 문장 소개 | 데스크톱 앱 · 브라우저 확장 · 클라우드 웹앱을 직접 만들어 본 풀스택 지향 개발자              |
| 방문자       | ① 채용 담당자: 3~5분 훑어봄 ② 실무 면접관: 아키텍처 · 요청 흐름 · 코드를 자세히 봄           |
| 목표 기준    | 3분 안에 "어떤 개발자인지" 파악 가능, 어느 화면에서든 2번 이하 클릭으로 연락 버튼 도달       |
| 사이트 형태  | 원페이지 (상단 고정 메뉴 클릭 시 해당 구역으로 스크롤)                                       |
| 디자인       | 깔끔한 포트폴리오가 기본, 게임 요소는 포인트로만 (상태 배지, 응원 EXP 게이지, LEVEL UP 연출) |

---

## 2. 결정 사항 (바꾸지 말 것, 바꾸면 여기에 기록)

| 결정                                                                                         | 이유                                                                      |
| -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| 한 문장은 "풀스택 지향 개발자" (C안)                                                         | 같은 과제를 하는 학생들과 구별되면서도 과하지 않게                        |
| 풀 RPG 디자인 → 깔끔한 디자인 + 게임 포인트로 축소                                           | 과제 점수 대비 작업량, 채용 담당자 가독성                                 |
| 프로젝트는 3개: 자기소개 웹앱, KeyBeat Pet, 탭 다마고치                                      | 롯데 AX 챌린지는 넣지 않기로 함                                           |
| 숙련도 바 사용 안 함                                                                         | 근거 없는 자기 평가로 보일 수 있음 → "기술 → 사용한 프로젝트" 연결로 대체 |
| 프론트엔드: **React + Vite (JavaScript)**                                                    | 사용자가 써 본 프레임워크                                                 |
| AWS 리소스: **콘솔에서 직접 생성** (수업에서 배운 방식)                                      | 과제 설명이 쉬움. 단, 스키마 · 리졸버 코드는 저장소에 원본을 보관         |
| AWS WAF **사용 안 함**                                                                       | 프리 티어가 없어 비용 발생. API Key 만료 기간을 짧게 두는 것으로 대체     |
| 리전: 서울 `ap-northeast-2`                                                                  | (CloudFront는 글로벌 서비스)                                              |
| AppSync 리졸버 언어: **JavaScript (APPSYNC_JS)**                                             | VTL보다 읽기 쉽고 React와 같은 언어                                       |
| AppSync 호출: Amplify 라이브러리 없이 **`fetch`로 직접 호출**                                | 요청 흐름 보기 기능에서 요청 · 응답을 직접 기록해야 해서                  |
| 기능 명세 중 "타이핑 반응 펫"은 **선택 기능**                                                | 일정에 여유가 있을 때만 구현                                              |
| 개발 도구: **VS Code 터미널** (Claude Code 사용 안 함)                                       | 유료 구독 없음. 과제의 Claude Code는 예시 (2026-11-24)                    |
| 1주차 소스 코드 대신 Vite + React 기본 프로젝트로 저장소 시작                                | 1주차 코드를 찾지 못함. 찾으면 나중에 합침 (2026-11-24)                   |
| CloudFront는 "권장 원본 설정"으로 생성(OAC · 버킷 정책 자동 적용), 종량제, WAF 사용 안 함    | 새 콘솔이 자동 설정해 줌, 비용 방지 (2026-11-24)                          |
| 기획서의 KeyBeat Pet "Windows · macOS" 문구는 그대로 둠                                      | 사용자 결정 (2026-11-24)                                                  |
| 자동 배포는 기획서대로 **GitHub Actions** 유지                                               | 사이트 실행 부분은 모두 AWS. 과제 자체가 GitHub — AWS 연동 (2026-11-24)   |
| Guestbook 기본 테이블 키: 파티션 `id` + 정렬 `createdAt` (B안), GSI `byType` 유지            | 과제가 정렬 키 설정을 요구함, 기획서와 충돌 없음 (2026-12-01)             |
| 이번 주 MVP 범위: 기능 2 · 3 필수, 기능 1 가능하면, 기능 4 화면 · 디자인 · Actions는 다음 주 | 과제 마감 안에 핵심(쓰기 트랜잭션 + 조회)을 확실히 (2026-12-01)           |
| AppSync API Key 만료 30일, 만료 전 연장                                                      | WAF 대신 짧은 만료 기간으로 노출 위험 줄이기 (2026-12-01)                 |

### 작업 방식

- 단계마다 **제출용으로 캡처할 화면**도 같이 알려 준다 (어디를 눌러서 무엇이 보이게 찍는지).
- claude.ai 대화에서는 코드를 **파일로 따로 만들지 말고 채팅에 바로 출력**한다 (사용자 선호).
- 명령은 **Windows PowerShell(VS Code 터미널)** 기준으로 안내한다.
- 한 번에 한 단계씩 진행하고, 단계가 끝나면 체크리스트를 갱신한다.

---

## 3. 화면 구성 (원페이지, 위에서 아래 순서)

| ID  | 이름        | 표시할 정보                                                                                                                                                      |
| --- | ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| S01 | Home        | 이름, 한 줄 소개, [이력서 PDF 다운로드] · [프로젝트 보기] 버튼, 상단 고정 메뉴(소개 / 프로젝트 / 사이트 구조 / 방명록 / 연락처), (선택) 화면 구석 타이핑 반응 펫 |
| S02 | 소개        | 학교 · 전공, 관심 분야(풀스택 웹, 클라우드), 영역별 기술 → 사용한 프로젝트 연결                                                                                  |
| S03 | 프로젝트    | 카드(데모 GIF 썸네일, 제목, 한 줄 설명, 영역 배지, 상태 배지, [자세히 보기]), 영역 필터 탭                                                                       |
| S04 | 사이트 구조 | 아키텍처 구성도, API 목록, 테이블 설계와 이유, 배포 방식, **요청 흐름 패널**                                                                                     |
| S05 | 방명록      | 응원 게이지(Lv., EXP 바), 작성 폼, [이 요청 따라가 보기] 링크, 목록(최신순 10개 + [더 보기])                                                                     |
| S06 | 연락처      | 이메일 [메일 보내기] · [주소 복사], GitHub 링크, 이력서 PDF                                                                                                      |

S02 기술 연결 내용:

- Frontend: React → 이 사이트 / JavaScript → 탭 다마고치
- Desktop: Windows · macOS 앱 → KeyBeat Pet
- Backend · DB: GraphQL(AppSync), DynamoDB → 이 사이트
- Infra: S3, CloudFront, GitHub Actions → 이 사이트
- 협업 · 버전 관리: Git 기능 단위 브랜치 → KeyBeat Pet

영역 배지 종류: `Frontend`, `Desktop`, `Backend`, `DB`, `Infra`
상태 배지 종류: `DONE`(완료, 초록), `IN_PROGRESS`(진행 중, 파랑)

---

## 4. 기술 구성

```
방문자 브라우저 (React 앱)
   │ ① HTTPS 접속
   ▼
CloudFront ──② OAC──▶ S3 (빌드 결과물, GIF, 이력서 PDF)

방문자 브라우저 ──③ GraphQL (x-api-key 헤더)──▶ AppSync ──④ 리졸버──▶ DynamoDB
                                                           (Projects / Guestbook / Stats)

GitHub push ──▶ GitHub Actions: npm run build → S3 업로드 → CloudFront 캐시 무효화
```

### 폴더 구조 (예정)

```
self-intro-webapp/
├─ frontend/                 # Vite + React
│  ├─ public/
│  │  ├─ resume.pdf
│  │  ├─ gifs/               # 프로젝트 데모 GIF
│  │  └─ architecture.png
│  ├─ src/
│  │  ├─ api/
│  │  │  ├─ client.js        # fetch 래퍼 + 요청 기록(trace)
│  │  │  └─ queries.js       # GraphQL 문자열 모음
│  │  ├─ components/
│  │  │  ├─ Header.jsx
│  │  │  ├─ Hero.jsx               # S01
│  │  │  ├─ About.jsx              # S02
│  │  │  ├─ Projects.jsx           # S03
│  │  │  ├─ ProjectModal.jsx
│  │  │  ├─ Architecture.jsx       # S04
│  │  │  ├─ RequestTracePanel.jsx
│  │  │  ├─ Guestbook.jsx          # S05
│  │  │  ├─ CheerGauge.jsx
│  │  │  ├─ Contact.jsx            # S06
│  │  │  └─ TypingPet.jsx          # (선택)
│  │  ├─ App.jsx
│  │  └─ styles/
│  ├─ .env.local             # 커밋 금지
│  └─ package.json
├─ backend/                  # 콘솔에 붙여 넣는 코드의 원본 보관용
│  ├─ schema.graphql
│  ├─ resolvers/
│  │  ├─ listProjects.js
│  │  ├─ listPosts.js
│  │  ├─ getStats.js
│  │  ├─ createPost.validateAndWrite.js   # 파이프라인 함수 1
│  │  └─ createPost.readStats.js          # 파이프라인 함수 2
│  └─ seed/projects.json
├─ .github/workflows/deploy.yml
├─ .gitignore                # (완료) node_modules, dist, .env*, *.csv, .aws
└─ docs/handoff.md           # 이 문서
```

### 환경 변수 (frontend/.env.local)

```
VITE_APPSYNC_URL=https://xxxx.appsync-api.ap-northeast-2.amazonaws.com/graphql
VITE_APPSYNC_API_KEY=da2-xxxx
```

- API Key는 빌드 결과물 안에 그대로 들어가므로 **어차피 공개된다고 보고** 설계한다. 그래서 리졸버 2차 검증이 필요하다.
- GitHub Actions에서는 같은 이름으로 Repository Secrets에 넣고 빌드 시 주입한다.

---

## 5. 데이터 설계

### DynamoDB 테이블

**Projects** (파티션 키 `id`: String)

| 속성        | 타입 | 예시 / 설명                                |
| ----------- | ---- | ------------------------------------------ |
| id          | S    | `self-intro-webapp`                        |
| order       | N    | 1 (화면 표시 순서)                         |
| title       | S    | 자기소개 웹앱                              |
| summary     | S    | 카드에 보일 한 줄 설명                     |
| status      | S    | `DONE` / `IN_PROGRESS`                     |
| areas       | L(S) | `["Frontend","Backend","DB","Infra"]`      |
| period      | S    | 2026.11 ~ 2026.12                          |
| role        | S    | 담당 역할                                  |
| tech        | L(S) | 사용 기술                                  |
| description | S    | 상세 설명                                  |
| features    | L(S) | 주요 기능 / 진행 중이면 "현재 구현된 기능" |
| nextPlan    | L(S) | 다음 버전 계획 (진행 중일 때만)            |
| result      | S    | 결과                                       |
| demoGif     | S    | `/gifs/keybeat.gif`                        |
| link        | S    | GitHub 주소                                |

**Guestbook** (파티션 키 `id`: String, 정렬 키 `createdAt`: String) — 2026-12-01 B안으로 결정

| 속성      | 타입 | 설명                                |
| --------- | ---- | ----------------------------------- |
| id        | S    | `util.autoId()`                     |
| type      | S    | 항상 `"POST"` (GSI용 고정값)        |
| name      | S    | 1~20자                              |
| message   | S    | 1~200자                             |
| createdAt | S    | ISO 8601 (`util.time.nowISO8601()`) |

- GSI 이름: **`byType`**, 파티션 키 `type`, 정렬 키 `createdAt`, 프로젝션 ALL
- 최신순 조회: `byType`에 `type = "POST"` 로 Query, `scanIndexForward: false`, `limit: 10`, `nextToken`
  - `type`은 DynamoDB 예약어라 조건식에서 `#type`(expressionNames)으로 써야 한다
  - `limit`은 리졸버에서 최대 20으로 제한 (API 키가 공개되므로 한 번에 많이 읽는 요청 방지)
  - 글 수가 limit의 배수이면 마지막 페이지에서도 `nextToken`이 오고 다음 요청이 빈 목록일 수 있음 → 프론트에서 빈 목록이면 [더 보기] 숨김

**Stats** (파티션 키 `id`: String)

| 속성 | 타입 | 설명                                      |
| ---- | ---- | ----------------------------------------- |
| id   | S    | 항상 `"cheer"`                            |
| exp  | N    | 누적 응원 EXP (`ADD exp :10` 으로만 증가) |

- 처음에 `{ id: "cheer", exp: 0 }` 항목을 콘솔에서 넣어 둔다.
- 레벨 계산은 프론트에서: `level = Math.floor(exp / 100) + 1`, 게이지 = `exp % 100`

### GraphQL 스키마 (backend/schema.graphql)

```graphql
enum ProjectStatus {
  DONE
  IN_PROGRESS
}

type Project {
  id: ID!
  order: Int!
  title: String!
  summary: String!
  status: ProjectStatus!
  areas: [String!]!
  period: String
  role: String
  tech: [String!]
  description: String
  features: [String!]
  nextPlan: [String!]
  result: String
  demoGif: String
  link: String
}

type Post {
  id: ID!
  name: String!
  message: String!
  createdAt: AWSDateTime!
}

type PostConnection {
  items: [Post!]!
  nextToken: String
}

type Stats {
  exp: Int!
}

# 요청 흐름 보기용: 서버에서 실제로 한 일
type TraceStep {
  step: String! # "VALIDATE" | "TRANSACT_WRITE" | "READ_STATS"
  detail: String! # 예: "Guestbook PutItem + Stats ADD exp 10"
}

type CreatePostResult {
  post: Post!
  stats: Stats!
  trace: [TraceStep!]!
}

type Query {
  listProjects: [Project!]!
  listPosts(limit: Int, nextToken: String): PostConnection!
  getStats: Stats!
}

type Mutation {
  createPost(name: String!, message: String!): CreatePostResult!
}
```

### 리졸버 구성

| 필드         | 종류           | 데이터 소스                       | 동작                                        |
| ------------ | -------------- | --------------------------------- | ------------------------------------------- |
| listProjects | 단위           | Projects                          | Scan → 결과를 `order` 오름차순 정렬 후 반환 |
| listPosts    | 단위           | Guestbook                         | GSI `byType` Query (위 조건)                |
| getStats     | 단위           | Stats                             | GetItem `id = "cheer"`, 없으면 `exp: 0`     |
| createPost   | **파이프라인** | 함수 1: Guestbook / 함수 2: Stats | 아래 참고                                   |

**createPost 파이프라인**

1. **함수 1 `validateAndWrite`**
   - `name`, `message` 앞뒤 공백 제거 → 길이 검사(1~20 / 1~200). 위반 시 `util.error("...", "ValidationError")`
   - `TransactWriteItems`로 두 작업을 한 번에:
     - Guestbook `PutItem` (id, type="POST", name, message, createdAt)
     - Stats `UpdateItem` `ADD exp :inc` (`:inc = 10`)
   - 만든 post를 `ctx.stash`에 저장, trace에 `VALIDATE`, `TRANSACT_WRITE` 추가
2. **함수 2 `readStats`**
   - TransactWriteItems는 갱신된 값을 돌려주지 않으므로 Stats를 GetItem으로 다시 읽음 (`consistentRead: true` — 방금 올린 exp를 바로 읽기 위해 강한 일관성 읽기)
   - trace에 `READ_STATS` 추가 → `{ post, stats, trace }` 반환

**주의**

- 트랜잭션이 두 테이블을 건드리므로, 함수 1 데이터 소스의 IAM 역할에 **Guestbook과 Stats 둘 다** 쓰기 권한이 있어야 한다.
- 이 부분이 가장 불확실한 부분이다(아래 7번). 막히면 대안: trace는 빼고 프론트 기록만으로 요청 흐름을 보여준다.

### 프론트 요청 기록 (src/api/client.js가 할 일)

- 모든 GraphQL 요청 직전 · 직후에 기록: `{ id, operationName, query, variables, startedAt, durationMs, response, error }`
- 이번 방문 동안만 메모리(React 상태 또는 모듈 변수)에 최근 5개 보관, 새로고침하면 초기화
- `createPost` 응답에는 서버 trace가 있으므로 합쳐서 표시, 조회 요청은 프론트 기록 + "어떤 테이블 / 인덱스를 썼는지" 고정 설명으로 표시

---

## 6. 기능별 동작과 완료 기준

### [기능 1] 프로젝트 살펴보기 (S03, S04)

- 목록: 페이지 로드 시 `listProjects` → 카드 표시, 영역 필터 탭으로 거르기(프론트 처리)
- 상세: [자세히 보기] → 모달(데모 GIF, 제목, 기간, 역할, 기술, 기능, 결과, 링크). 진행 중이면 "현재 구현된 기능" / "다음 버전 계획" 구분. 자기소개 웹앱 상세의 [사이트 구조 보기] → 모달 닫고 S04로 스크롤
- 닫기: X, 바깥 클릭, ESC → 스크롤 위치 유지
- 로딩 표시 / 실패 시 안내 + [다시 시도]

완료 기준

- [ ] 3개 카드가 `order` 순으로 보인다
- [ ] 필터 탭마다 해당 영역 배지가 있는 카드만 보인다
- [ ] 값이 없는 항목(링크, 다음 버전 계획)은 숨겨진다
- [ ] 모달을 세 가지 방법으로 닫을 수 있고 스크롤 위치가 유지된다
- [ ] API 주소를 일부러 틀리게 하면 오류 안내와 [다시 시도]가 보인다

### [기능 2] 방명록 작성 + 응원 EXP (S05)

- 입력 규칙: 이름 1~20자, 메시지 1~200자, 앞뒤 공백 제거 후 검사, 조건 불충족 시 버튼 비활성화, 저장 중 버튼 잠금
- 성공: 입력창 비움 → 새 글 맨 위 → "+10 EXP" 표시 → 100 단위 넘으면 "LEVEL UP!" → [이 요청 따라가 보기] 링크 표시
- 실패: 입력 유지 + 오류 안내

완료 기준

- [x] 빈 값 / 21자 이름 / 201자 메시지는 버튼이 눌리지 않는다
- [x] 저장 후 DynamoDB 콘솔에서 Guestbook 항목과 Stats exp 증가가 **둘 다** 확인된다
- [x] 화면을 거치지 않고 콘솔(AppSync 쿼리 편집기)에서 201자 메시지를 보내면 `ValidationError`가 난다
- [x] exp가 90일 때 글을 쓰면 LEVEL UP이 보인다 (Stats exp를 콘솔에서 90으로 바꿔 테스트)

### [기능 3] 방명록 조회 (S05)

- 최신 10개 + 응원 게이지 → [더 보기]로 10개씩 추가 → 더 없으면 버튼 숨김, 글이 없으면 "첫 응원을 남겨 주세요"

완료 기준

- [x] 글 11개 이상일 때 [더 보기]로 다음 글이 이어서 나오고 중복이 없다 (`PAGE_SIZE`를 잠깐 2로 줄여 확인)
- [x] 마지막 페이지에서 버튼이 사라진다 (글 수가 배수면 빈 페이지를 한 번 받은 뒤 사라짐)

### [기능 4] 요청 흐름 보기 (S04, S05)

- [이 요청 따라가 보기] 또는 S04 패널에서 요청 선택 → 단계 표시: ① 보낸 GraphQL(쿼리 · 입력값) ② AppSync 검증 결과 ③ DynamoDB 처리 내용 ④ 응답 ⑤ 소요 시간(ms)
- 보낸 요청이 없으면 페이지 로드 때의 `listProjects`를 예시로 표시
- 이번 방문의 요청만, 최근 5개

완료 기준

- [ ] 방명록 작성 후 링크를 누르면 S04로 이동하고 방금 요청이 펼쳐져 있다
- [ ] createPost는 서버 trace 3단계(VALIDATE, TRANSACT_WRITE, READ_STATS)가 보인다
- [ ] 새로고침하면 기록이 비워진다

### [기능 5] (선택) 타이핑 반응 펫

- 키를 누르면 타이핑 동작(키보드 왼쪽 키 = 왼손, 오른쪽 키 = 오른손), 3초 입력 없으면 기본 자세
- 클릭 시 "KeyBeat Pet을 웹으로 옮긴 미니 버전이에요" 말풍선 + KeyBeat Pet 상세 링크
- [끄기] 버튼, 모바일에서는 기본 숨김, 서버 통신 없음

### 화면에만 있는 동작 (기능 명세에서는 뺐음)

- S06 [주소 복사]: 클립보드 복사 후 "복사되었습니다" 2초 표시 / [메일 보내기]: `mailto:` 링크 / GitHub 링크: 새 탭

---

## 7. 위험과 구현 순서

가장 불확실한 것

1. AppSync JS 리졸버에서 **두 테이블에 걸친 TransactWriteItems**
2. 리졸버가 응답에 **trace 정보**를 담아 주는 구조

→ 배포 뼈대 직후 이 두 가지를 먼저 검증한다. ②가 막히면 요청 흐름 보기는 프론트 기록만 보여주는 방식으로 줄인다.

---

## 8. 단계별 체크리스트

### 0단계: 준비 (= 주간 과제 "AWS 환경구성 및 개발환경 구축" 앞부분)

- [x] Git · Node.js 설치 확인 (Claude Code는 사용 안 함)
- [x] IAM 사용자 생성 + AWS CLI `aws configure` (서울 리전), `aws sts get-caller-identity` 확인
- [x] GitHub 저장소 만들기 (1주차 코드 대신 Vite 프로젝트로 시작)
- [ ] 폴더 구조 뼈대 (`backend/`, `docs/`) 만들고 이 문서를 `docs/handoff.md`로 저장
- [x] `npm create vite@latest frontend -- --template react`
- [x] AWS 예산 알림(Budgets) 설정 — 제로 지출 예산 템플릿, 이메일 알림 (2026-12-01)
- [ ] (나중에) 1주차 소스 코드를 찾으면 저장소에 합치기

### 1단계: 화면 뼈대 + 배포 (데이터 없이)

- [ ] S01~S06 구역과 상단 고정 메뉴, 스크롤 이동
- [x] S3 버킷 만들기 (퍼블릭 차단 유지)
- [x] CloudFront 배포 만들기: 원본 S3 + **OAC**, 기본 루트 객체 `index.html`, 버킷 정책 적용
- [x] 직접 `npm run build` 후 `dist/` 업로드해서 CloudFront 주소로 접속 확인 (Vite 기본 화면)
- [ ] GitHub Actions `deploy.yml`: checkout → `npm ci` → `npm run build`(Secrets로 환경 변수 주입) → `aws s3 sync dist/ s3://버킷 --delete` → `aws cloudfront create-invalidation --paths "/*"`
- [ ] Actions용 IAM 사용자: 해당 버킷 읽기/쓰기/삭제 + `cloudfront:CreateInvalidation`만 허용하는 최소 권한, 액세스 키는 GitHub Secrets에만 저장

### 2단계: 방명록 작성 트랜잭션 + 요청 흐름 검증 (고위험 먼저) — 주간 과제 "MVP 구현 및 디버깅"

- [x] Guestbook 테이블 키 결정 → B안 (`id` + `createdAt`) (2026-12-01)
- [x] DynamoDB Guestbook(`id` + `createdAt`, GSI `byType`) · Stats 생성(온디맨드), Stats 초기 항목 `{ id: "cheer", exp: 0 }` (2026-12-01)
- [ ] (기능 1 할 때) Projects 테이블 생성
- [x] IAM 서비스 역할 `appsync-selfintro-dynamodb-role` + 정책 `appsync-selfintro-dynamodb-policy` (신뢰 정책에 `aws:SourceAccount` 조건) (2026-12-01)
- [x] AppSync API `self-intro-api` 생성(API Key 인증, 만료 2026-12-31), 스키마 붙여 넣기 (2026-12-01)
- [x] 데이터 소스 연결 (직접 만든 역할 선택): `GuestbookTable`, `StatsTable` (2026-12-01) / `ProjectsTable`은 기능 1 할 때
- [x] createPost 파이프라인 리졸버(함수 1 `validateAndWrite`, 함수 2 `readStats`) 작성 (2026-12-01)
- [x] AppSync 콘솔 쿼리 편집기로 정상 / 검증 실패(201자 → `ValidationError`) 테스트 (2026-12-01) — 트랜잭션 두 테이블 동시 쓰기 동작 확인(7번 위험 1 해소), trace 3단계 응답 확인(위험 2 해소)
- [x] `.env.local`(커밋 제외 확인), `src/api/queries.js`(GraphQL 변수 사용), `src/api/client.js`(fetch + 최근 5개 요청 기록) → 로컬에서 exp · 목록 조회 확인 (2026-12-01)
- [x] S05 방명록 화면(`Guestbook.jsx`, `CheerGauge.jsx`, `styles/guestbook.css`) 로컬 확인 (2026-12-01) — 포인트 색은 임시로 `--accent: #4f46e5`, [이 요청 따라가 보기] 링크는 4단계에서
- [x] 기능 2 완료 기준 통과 (로컬, 2026-12-01)
- [x] CloudFront 주소에 다시 배포해서 동작 확인 (수동 `npm run build` → `aws s3 sync dist/ s3://self-intro-webapp-bhyo10 --delete` → `aws cloudfront create-invalidation --distribution-id EQ4MRI5D061HA --paths "/*"`) (2026-12-01)

### 3단계: 조회 기능

- [ ] `seed/projects.json` 작성 후 Projects 테이블에 입력
- [x] listPosts(GSI `byType` Query, limit 최대 20), getStats 리졸버 + 쿼리 편집기 테스트 (2026-12-01)
- [ ] listProjects 리졸버 (Projects 테이블 · `ProjectsTable` 데이터 소스 만든 뒤)
- [ ] 기능 1, 3 화면 연결, 완료 기준 통과

### 4단계: 요청 흐름 패널 + 사이트 구조 화면

- [ ] S04 내용(구성도, API 목록, 테이블 설계 이유, 배포 방식)
- [ ] RequestTracePanel, [이 요청 따라가 보기] 이동
- [ ] 기능 4 완료 기준 통과

### 5단계: 마무리

- [ ] 반응형(모바일) 확인, 이력서 PDF · GIF 넣기
- [ ] 목표 기준 점검: 3분 안에 파악 가능한지, 연락 버튼까지 2클릭 이하인지
- [ ] (선택) 타이핑 반응 펫

---

## 9. 아직 정하지 않은 것 / 사용자가 채워야 할 것

- [ ] 프로젝트 3개의 실제 내용: 기간, 역할, 기술, 기능, 결과, 다음 버전 계획, GitHub 링크
- [ ] 데모 GIF 3개, 이력서 PDF
- [ ] 이메일 주소, GitHub 프로필 주소
- [x] KeyBeat Pet 지원 플랫폼 문구: 기획서대로 "Windows · macOS" 유지하기로 결정 (2026-11-24)
- [ ] 디자인 세부: 포인트 색 1개, 본문 폰트, 게임 요소(배지 · 게이지 · LEVEL UP)에만 쓸 폰트 — 정해지면 여기에 기록
- [ ] 도메인: 기본은 CloudFront 기본 주소 사용
- [ ] 기획서 수정본(Projects 속성에 `result` 추가)을 냈는지 확인 — 안 냈다면 `result`는 상세 창에서 빼거나 다른 속성(description)에 합치는 방법을 같이 정하기

---

## 10. 디버깅 기록 (주간 과제 "디버깅 이력서" 원본)

오류가 나면 **고치기 전에** 에러 메시지와 화면을 먼저 캡처하고 아래 양식으로 적는다. 나중에 이걸 그대로 정리해서 제출한다.

| #   | 날짜       | 어디서 (콘솔 / 터미널 / 브라우저) | 증상 · 에러 메시지                                                                                                                                                                                              | 원인 분석                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | 해결 과정                                                                                                                                | 확인 방법 · 캡처                                                                                                                                                                                 |
| --- | ---------- | --------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | 2026-12-01 | 터미널 (VS Code PowerShell)       | createPost 테스트용 GraphQL mutation을 PowerShell에 붙여 넣음 → `mutation : 'mutation' 용어가 cmdlet, 함수, 스크립트 파일 또는 실행할 수 있는 프로그램 이름으로 인식되지 않습니다` (`CommandNotFoundException`) | GraphQL 문은 AppSync 콘솔 **쿼리 편집기**에서 실행해야 하는데, 201자 문자열을 만드는 PowerShell 명령과 같은 단계에 있어서 실행 위치를 혼동함. PowerShell은 `mutation`을 명령어 이름으로 해석함                                                                                                                                                                                                                                                                                                                                                           | 터미널에서는 `"가" * 201 \| Set-Clipboard`만 실행하고, mutation은 AppSync 쿼리 편집기에 붙여 넣어 실행                                   | 쿼리 편집기에서 `ValidationError` 응답 확인 완료 (2026-12-01)                                                                                                                                    |
| 2   | 2026-12-01 | AppSync 콘솔 쿼리 편집기          | 201자 메시지 테스트에서 `Syntax Error: Unexpected character: U+AC00.`                                                                                                                                           | U+AC00은 "가" 글자. 자리 표시 문자열을 지우고 클립보드 내용을 붙여 넣는 과정에서 "가…"가 문자열 따옴표 바깥에 놓여 GraphQL 파서가 문법 오류로 처리함 (리졸버까지 가기 전 단계의 오류)                                                                                                                                                                                                                                                                                                                                                                    | 손으로 고치는 단계를 없애고, 201자 메시지가 이미 들어 있는 mutation 전체를 한 번에 붙여 넣어 실행                                        | 201자 메시지가 들어 있는 mutation 전체를 붙여 넣어 `ValidationError` 응답 확인 완료 (2026-12-01)                                                                                                 |
| 3   | 2026-12-01 | AppSync 콘솔 쿼리 편집기          | 테스트 3(`listPosts(limit: 2)` + `getStats`) 실행 → `"data": null`, `Cannot return null for non-nullable type: 'PostConnection' within parent 'Query' (/listPosts)` (`locations: null`)                         | **listPosts 코드를 listPosts가 아니라 `listProjects` 필드에 연결함** (리졸버 목록에서 이름이 비슷한 행을 잘못 누름). listPosts에는 리졸버가 없어서 AppSync가 null을 돌려줬고, 스키마에서 `PostConnection!`(null 불가)이라 오류, Query 필드가 모두 null 불가라 `data` 전체가 null이 됨. 범위 좁히기: ① getStats만 실행 → 정상 ② listPosts만 실행 → 같은 오류 ③ 코드 전체 다시 붙여 넣고 저장 → 같은 오류 ④ response를 고정값으로 바꿔도 같은 오류 → "저장한 코드가 요청에 안 쓰인다" → 리졸버 화면 제목이 `해석기: listProjects: [Project!]!`인 것을 발견 | listProjects에 잘못 붙은 리졸버 삭제 → `Query.listPosts`에 단위 리졸버(`GuestbookTable`)로 다시 연결 · 코드 붙여 넣기 · 저장 → 다시 실행 | listPosts에 다시 연결한 뒤 테스트 3(최신순 목록 + exp) · 테스트 4(`nextToken`으로 다음 페이지) 정상 확인 (2026-12-01). 교훈: 리졸버 편집 화면 제목(`해석기: 필드명`)으로 어느 필드인지 먼저 확인 |
| 4   |            |                                   |                                                                                                                                                                                                                 |                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |                                                                                                                                          |                                                                                                                                                                                                  |

자주 나올 만한 오류 (미리 알아 두기)

- `AccessDeniedException ... dynamodb:PutItem` → 데이터 소스 IAM 역할에 권한 부족 (특히 트랜잭션에서 Stats 쪽)
- `TransactionCanceledException` → 트랜잭션 안의 작업 하나가 실패 (키 이름 오타, 조건식 등)
- `ValidationException: The provided key element does not match the schema` → 테이블 키(파티션/정렬 키)와 리졸버의 key가 다름
- 브라우저 `401 UnauthorizedException` → API Key 틀림 · 만료, `.env.local` 값이 빌드에 안 들어감 (Vite는 `VITE_`로 시작해야 함, 바꾼 뒤 다시 빌드)
- CloudFront에서 옛 화면이 보임 → 캐시 무효화(`/*`)를 안 했거나 브라우저 캐시
