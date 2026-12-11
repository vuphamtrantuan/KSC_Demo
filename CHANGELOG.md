# Changelog

## 2026-12-11

### Added

- Trang `/pitch`: thuyết trình mở đầu dạng HTML slide deck, điều hướng ←/→/Space/swipe; portal nút **Mở thuyết trình mở đầu** mở trang này thay vì PDF ~3MB; middleware cho phép `/pitch` không cần session.
- `/pitch`: gộp pain + nhu cầu thành 1 slide — list đủ pain point (Nhóm/Vấn đề/Hậu quả), nhóm theo 3 đối tượng; gộp 3 slide vấn đề/giải pháp thành 1 bảng; SIPOC dạng table.
- `/pitch` pain Ban ĐH: hậu quả «Quy định đổi liên tục» = lịch sử/thành tích xáo trộn theo thời điểm ban hành (không còn «hard-code»).
- `/pitch`: gộp slide Ý tưởng + Giải pháp/đánh đổi + Ba nguyên tắc thành 1 slide.
- `/pitch` slide Bài toán: bổ sung phạm vi nền tảng / ba cấp / quy mô pilot→full + ghi chú chỉ tiêu độc lập.
- `/pitch`: gộp 3 phương án tiếp cận thành 1 slide (luồng + ưu + đánh đổi; GP2 có nhãn SaaS theo users).

### Changed

- `/pitch`: `.btn` / link căn giữa chữ; 3 phương án dùng grid `auto-flow: column` để hàng (tiêu đề / luồng / ưu / đánh đổi) thẳng hàng ngang.
- `/pitch` badge chi phí trên cả 3 giải pháp: GP1 hạ tầng/bảo trì · GP2 SaaS theo users · GP3 AI Agent/APIs.
- Nhân viên (`/monitor` lọc NV): **Đóng góp nền tảng** chuyển xuống cùng hàng với **Tài khoản công việc** (bớt khoảng trống dọc); company/department giữ pie ở hàng KPI dưới.

### Fixed

- Pie **Đóng góp nền tảng**: sau soft-nav đổi filter (phòng/kỳ/NV) Chart.js giữ canvas cũ (tổng ĐÃ XM không đổi dù % trùng giữa phạm vi); remount theo fingerprint số liệu + center đọc meta từ options.
- DB perf: nộp/duyệt minh chứng chỉ `recomputeScoresForScope(broker × task_date)` thay vì full wipe `score_daily`; full recompute giữ cho `/api/recompute` / restore / reset; upsert theo unique key; paginate raw event loaders (`loadPlatformEvents`, platform-subset scores); thu hẹp cột `listScores`; timing log `[db]` trên monitor/export/recompute.

## 2026-12-10

### Fixed

- Drill-down Phòng → Nhân viên: FilterBar hydrate từ `avi_scope` phía server + đồng bộ lại sau soft-nav, để select Phòng/Team/NV fill sẵn (tránh vẫn hiện «Tất cả» dù trang đã lọc).
- CSV xuất KPI khớp Excel: cùng sheet `KPI` (cùng hàng/cột/ô); CSV sinh từ worksheet XLSX, dấu phân cách `;` + dòng `sep=;` + UTF-8 BOM để Excel (locale VN) mở đủ cột như file `.xlsx` thay vì dồn một cột / trông thiếu dữ liệu.
- Nộp minh chứng trùng: API trả `hard_blocks` / `duplicate_of` / `can_verify`; form hiện banner lỗi rõ («không thể duyệt» + hồ sơ gốc); hàng đợi sắp mới nhất trước + ghi chú chặn Duyệt trên thẻ; activity dùng `task_date` checklist và gắn `is_duplicate` khi trùng để còn hiện trong danh sách ngày / Bản ghi.
- Xuất Excel/CSV: không còn sheet/khối `Bo_loc` (liệt kê bộ lọc); chỉ xuất dữ liệu KPI đã áp dụng bộ lọc hiện tại (phòng/team/NV/ngày/metric/pilot) giống màn giám sát.
- CSV xuất KPI thiếu cột: header trước đây lấy từ hàng đầu (tổng phòng) nên bỏ `department_id` / `team` / `pilot` / `in_window` của hàng nhân viên; giờ schema scope đủ cột + gom header từ mọi hàng.
- Xuất KPI: `format=xlsx` trả file Excel thật (sheet `KPI`); cùng bộ lọc `avi_scope` với màn giám sát (`getScopedScores`, metrics active); company/department = object×metric (FR-08), employee = ngày×metric kèm POST chế biến/tự phát triển (FR-07).
- Nộp minh chứng trên Vercel: không ghi `public/evidence` (EROFS `/var/task`); upload ảnh vào Supabase Storage bucket public `evidence`, URL xem qua `storage/v1/object/public/…`; hash ảnh đọc từ Storage khi không có file local.

### Added

- Script `web/scripts/check-export-parity.ts`: kiểm tra CSV/Excel cùng số hàng/cột/ô (company/department/employee), BOM + `sep=;`.
- Chatbot: bộ đếm lượt chat theo giờ lịch VN trong DB (`agent_chat_hour_quota` + RPC `get_agent_chat_quota` / `consume_agent_chat_quota`); tối đa **50**/giờ (dùng chung toàn hệ thống), reset khi sang giờ mới; hiển thị `đã dùng/50` trong khung trợ lý; `POST /api/agent` trả 429 khi hết lượt; `GET /api/agent/quota` đọc số hiện tại.

### Fixed

- Vercel env: đồng bộ lại `ANTHROPIC_API_KEY` (đã xác nhận Messages API + `claude-sonnet-5-5` trả 200) cùng Supabase URL/anon/service_role với `web/.env.local` trước khi redeploy production.

### Added

- `SRS/Diem_can_thao_luan_khi_trien_khai.pdf` — điểm cần thảo luận khi phỏng vấn: lý do chọn live web app; yêu cầu chưa rõ + giải pháp tạm thời/mở rộng; đề xuất AI Companion và giới hạn demo.
- Trang chủ portal 2 hệ thống: **Giám Sát Truyền Thông** và **Báo Giá Căn Hộ** — bỏ chọn Role trước khi vào giám sát; Role đổi trong topbar sau khi vào module.
- Module **Báo giá căn hộ** (`/quotation`): tra cứu 10 căn từ `Du_lieu_bao_gia.xlsx`, so sánh 3 PTTT, phiếu báo giá theo `Mau_bao_gia_trong.pdf` (in / Save as PDF); chặn RESERVED/SOLD; tab sửa chiết khấu & tiến độ thanh toán; engine tính giá thuần (làm tròn đồng, đợt cuối hấp thụ chênh lệch).

### Changed

- Giám sát: vào hệ thống hoặc đổi màn (TopNav / SoftLink sang path khác) → reset filter KPI/hàng đợi về mặc định kỳ và **đóng cửa sổ chat**; đổi bộ lọc trên cùng màn không reset. Chat mặc định đóng.

### Fixed

- Tách `getScopeCookie` sang `scopeCookie.server.ts` (dùng `next/headers`) — file `scopeCookie.ts` còn lại an toàn cho Client Components; sửa lỗi `/queue` (`cookies is not defined`).
- Trợ lý chat: `ANTHROPIC_API_KEY` cũ invalid (401) khiến `/api/agent` không trả lời; đã thay key mới và restart `npm run dev` — chat trả lời bình thường.

### Changed

- Cookie-only state: identity chỉ từ cookie phiên đã ký (`avi_demo_session`); filter/UI (kỳ, phòng, team, NV, nền tảng, tab, hàng đợi…) nằm trong `avi_scope`. URL app chỉ còn path (`/monitor`, `/queue`…) — middleware strip query để chặn spoof quyền / copy link filter. SoftLink hấp thụ query legacy vào cookie rồi refresh; FilterBar/QueueFilters ghi cookie + `router.refresh()`. Export/agent đọc session+scope từ cookie, không tin query client.

### Fixed

- Vercel build: sửa lỗi TypeScript (`fetchAll`, `listScores`, `filterOptionsCache`, `AgentChat`, `FilterBar`, `monitor`, `rules/restore`) và path ảnh minh chứng trong `evidenceContext` để Turbopack không trace cả project.

### Added

- Vercel: gắn `SUPABASE_SERVICE_ROLE_KEY` (secret format `sb_secret_…`) Production/Preview/Development và redeploy để admin/recompute dùng được.
- Vercel deploy config: `web/vercel.json` (Next.js, region `sin1`); root `.gitignore` loại `UI_Guide/` + `SRS/`; `.env.example` + README ghi rõ env cho AI Agent (`ANTHROPIC_API_KEY`) và Root Directory = `web`.
- Topbar: đổi vai trò bằng dropdown tại huy hiệu (Ban điều hành / Trưởng phòng / Nhân viên) — set cookie phiên và giữ màn hiện tại nếu được phép, không quay về trang chọn vai trò.

### Changed

- Hard reset overlay: upsert lại `interaction_events` / `post_events` từ sheet (`evidence_status` PENDING/VERIFIED/REJECTED/UNAVAILABLE) thay vì chỉ gỡ EV-/PV-; hồ sơ nộp fixture vẫn về PENDING.
- Hàng đợi duyệt chỉ còn hồ sơ nộp (`evidence_submissions` / S01…) đúng sheet + UI Guide; không trộn bài đăng/tương tác sheet thành thẻ «Nhật ký gốc». Trạng thái PENDING/VERIFIED của `posts`/`interactions` xem ở Bản ghi.
- Chat bên trái trên mọi màn trong app shell: trợ lý giám sát truyền thông, câu gợi ý, catalog nội bộ (chữ, số, liên kết) do app vẽ.
- Tool đọc cho trợ lý (`/api/agent-tools/*`): tìm nhân viên, KPI một người, xếp hạng thấp/cao, tổng hợp phòng, tồn đọng trong phạm vi phiên, quy định đang áp dụng. Tool chỉ đọc.

### Changed

- Hàng đợi duyệt: link không phải bài Facebook/TikTok/YouTube/Zalo (kể cả `example.invalid` lệch bài đã khai), thiếu ảnh, và LIKE/SHARE/COMMENT trùng cùng người + bài hoặc URL + loại + ngày được cảnh báo và chặn nút Duyệt.
- Hàng đợi duyệt: lọc theo trạng thái, ngày nộp, phòng/nhân viên, loại việc, cảnh báo và ô tìm; bộ lọc giữ trong cookie scope (không trên URL). Ngày nộp mặc định là mọi ngày, không lấy kỳ KPI trên màn hình.
- Hàng đợi duyệt gộp hồ sơ nộp và nhật ký gốc thành một danh sách. Cùng bộ lọc trạng thái: PENDING của data gốc là đang chờ duyệt. Dòng phát sinh EV-/PV- không lặp lại hồ sơ nộp.
- Tắt huy hiệu công cụ Next.js lúc chạy local vì nó che nội dung.
- Trợ lý: nút «Xóa lịch sử» xóa đoạn chat của phiên đang mở và đưa về câu chào. Câu trả lời đang chờ không ghi lại sau khi xóa.
- API `platform_posts`: số bài đăng của một phòng trong một ngày, tách Facebook, TikTok, YouTube, Zalo. Đọc `post_events`, không lấy tổng kỳ đang lọc.
- Trợ lý: đầu mỗi câu trả lời hiện thời gian phản hồi và số token đã dùng (vào, ra, cộng cả các lượt tool).
- Trợ lý: nút xem chi tiết một môi giới nằm trong thẻ của người đó, không xếp thành hàng nút riêng phía dưới.
- Trợ lý: «hôm nay cần làm gì» dùng ngày lịch Việt Nam và checklist quy định của ngày đó, không lấy kỳ đang lọc trên màn hình.
- Trợ lý là khung nổi góc phải, rộng gấp đôi khi mở. Nút robot mở khung; nút đó và dấu × đóng khung. Đổi phiên (vai trò, nhân viên, phòng) thì lịch sử chat của phiên đó tách riêng, không dùng chung đoạn chat.
- Trợ lý không kết luận từ bản tổng hợp phòng. Câu hỏi nhân viên thấp nhất hoặc cao nhất gọi xếp hạng verified/target (mặc định cộng LIKE, SHARE, COMMENT, POST; nêu một metric thì tính metric đó). Người có target 0 không xếp. Hòa thì nêu nhóm cùng tỷ lệ, cắt theo limit.
- Trợ lý chat gọi route server và trả lời theo quy định đang áp dụng, tồn đọng minh chứng, và KPI đúng phạm vi phiên. Giao diện chỉ còn lời sản phẩm (Trợ lý · Giám sát truyền thông). Lệnh đổi LIKE hiện thẻ trước khi áp dụng và mở Quy định; chat không ghi đè bảng rules.
- Chat: thêm mẫu lệnh sửa LIKE, tổng hợp phòng theo phiên, phân biệt Thiếu với Sai giờ, và mở nhật ký. Khớp từ khóa dự phòng cũng bỏ dấu.

## 2026-12-09

### Added

- Tham chiếu A2UI: skill `a2ui`, `a2ui-migration`, `a2ui-triage-bot` trong `.agents/skills/` (chưa gắn renderer vào app)
- Ảnh minh chứng demo: `web/data/images_ref/` phục vụ qua `/api/images-ref/:file` (không lưu blob trong DB); Bản ghi hiện thumbnail; checklist/hàng đợi resolve ACT_*/POST_*
- **Phiên bản quy định**: bảng `rules_versions` (version · ngày giờ · nội dung); mỗi lần Lưu snapshot bộ cũ; click xem read-only giống bảng rule; **Phục hồi** lưu bộ hiện tại thành version mới rồi áp dụng bản chọn + recompute
- RulesEditor: **Xóa rule** (confirm → áp dụng khi Lưu; API sync + audit `DELETE_RULE`); khung giờ Start/End dùng **scroll chọn giờ** (không nhập text)
- RulesEditor: chế độ **Sửa** (icon) tránh sửa nhầm; nền tảng + Cộng dồn dạng chip/icon; **Thêm rule** (upsert API) — requirement cho phép cấu hình KPI
- Quy định theo nền tảng: `rules.platforms[]` + `aggregate` (cộng dồn)
- `score_daily.platform`: cộng dồn (`''`) hoặc từng nền khi tắt cộng dồn; scoring/recompute cập nhật
- Checklist **Công việc ngày** trên KPI nhân viên (từ rules × score ngày `dateTo`) + link nộp minh chứng prefill
- Nộp minh chứng: dropdown mã bài công ty (lọc theo nền tảng + allow_*), dropdown TK công việc, upload ảnh vào `public/evidence/` (API multipart)

### Changed

- Điều hướng trên **thanh trên**: chỉ hiện nhóm cha; menu con mở khi hover hoặc click
- Phiên bản quy định: cột nội dung chỉ còn lý do và số rule; chi tiết từng rule chỉ hiện khi click dòng
- Màn toàn hệ thống: hàng tồn đọng (tiêu đề **Số lượng tồn đọng.**) với thanh tỉ lệ Chờ duyệt / Không thể xác minh
- Bộ lọc Phòng / Team / Nhân viên: không giữ cache rỗng sau khi seed lại; tải lại nếu danh sách trống
- KPI cá nhân: ngày chưa có dòng `score_daily` vẫn hiện chỉ tiêu theo rule đang hiệu lực và cảnh báo Thiếu, cùng cách với Công việc ngày
- Khôi phục dữ liệu gốc: giữ fixture, chỉ xóa hồ sơ nộp mới và event `EV-`/`PV-`, trả quy định về file gốc rồi tính lại KPI
- KPI cá nhân: bỏ dòng chú thích Sai giờ / Thiếu dưới bảng chi tiết ngày
- Hàng đợi duyệt: bỏ dòng giới hạn đối chiếu; mỗi hồ sơ là **thẻ** (ảnh, link, cảnh báo, nút duyệt) thay cho bảng
- Bỏ màn **Nộp minh chứng** riêng (menu và `/submit`). Nhân viên nộp trong **Công việc ngày**
- Nộp ảnh trùng: upload được đổi tên nên so theo tên file không thấy. Giờ so SHA-256 nội dung file; bản sau hiện **Ảnh dùng lại** (hàng đợi + dòng kết quả khi nộp). Ảnh lệch link chỉ áp cho file demo `POST_*` / `ACT_*`, không gắn nhầm mọi ảnh upload
- Cảnh báo khi nộp ghi rõ lý do (nền tảng khai vs link, chủ tài khoản vs nguồn, ID trùng, ảnh, giờ quan sát). **Ngoài giờ** lấy giờ đăng trong bảng xác thực, không lấy lúc bấm nộp
- Xác thực T10–T13: `assessSubmission` dùng chung cho seed, nộp và duyệt (canonical, chủ bài, access, ảnh trùng/cắt/lệch link, URL, khung giờ). Seed ghi `warning_flags` + `canonical_object_id`, hồ sơ vẫn PENDING — chưa vào nhật ký. VERIFIED bị chặn khi còn cờ cứng (sai chủ, trùng canonical, URL hỏng, POST thiếu ảnh, hạn chế/xóa, ảnh lệch link). Ngoài giờ vẫn duyệt được nhưng `in_window` false nên không tính đạt
- Giờ hoạt động: `promoteEvidence` ghi `occurred_at = submitted_at` và `local_date` = ngày Việt Nam của mốc đó (không còn 12:00 theo `task_date`). Fixture giữ `submitted_at` là giờ làm; nộp mới vẫn đóng dấu giờ tường
- Hàng đợi duyệt: nhãn cảnh báo tiếng Việt + đối chiếu khai báo / nguồn (tài khoản, loại bài, canonical, ảnh). Ghi rõ giới hạn: tên file + bảng giả lập, không OCR, không vào tài khoản; `example.invalid` chỉ qua `url_lookup`
- KPI mặc định 2026-12-07..2026-12-09 (trước đó tới 11/12) để tổng T07–T09 không kéo ngày xác thực. Xem 10–11 bằng cách lọc kỳ hoặc mở hàng đợi
- Checklist: click bản ghi trong **Đã nộp / ghi nhận** → Bản ghi chứng cứ (lọc NV+ngày, `focus` scroll/highlight dòng)
- Checklist **Công việc ngày**: tách **Sai giờ** (đủ XM ngoài khung) vs **Thiếu**; header đếm riêng; nút **Nộp đúng giờ** khi sai giờ
- Bản ghi chứng cứ: tách chỉ tiêu / loại bài / nền tảng / tài khoản / bài nguồn / **Đúng giờ·Sai giờ** / trùng — khớp chức năng tối thiểu nhật ký
- KPI cá nhân: **Sai giờ** (đủ XM ngoài khung) vs **Thiếu** (không nộp đủ); bỏ nhãn “nộp trễ / còn thiếu” gây lẫn
- KPI cá nhân: bỏ cột Đúng giờ → cột **Sai giờ** + khung giờ dưới loại POST
- KPI cá nhân: bỏ dòng **POST tổng** trong bảng chi tiết ngày (chỉ còn chế biến / tự phát triển)
- Quy định: cột **Hiệu lực từ** (`effective_from`) trên bảng rule + lưu khi Lưu; chấm điểm lọc rule theo ngày; phiên bản khớp live hiện **tick xanh** Đang áp dụng
- **POST**: bỏ rule/nộp chứng cứ `ALL` — POST tổng = cộng COMPANY_ADAPTED + SELF_CREATED (đạt khi cả 2 loại đạt, không bù trừ); seed xóa R04
- Nhân viên đạt: tỷ lệ = đạt/xác định được; **Chưa XM báo riêng** trong ô (không gộp vào cột thiếu / không tô xanh khi còn chờ XM)
- Cột flip Nhân viên đạt: nhãn **NV chưa đạt** (thay Thiếu NV-ngày)
- Cột flip: **Thiếu khối lượng** (Σ target−verified) vs **NV chưa đạt** (Σ short chắc) — trước đó cờ 0/1 trùng nhau trên data demo
- Cột **Cần rà soát**: tách tiêu chí theo flip — Công việc = thiếu khối lượng/minh chứng; Nhân viên đạt = thiếu NV-ngày/minh chứng
- KPI: **Đóng góp nền tảng** + **Cần rà soát** cùng 1 hàng; list rà soát click → mở nhân viên
- Đóng góp nền tảng: màu tương phản YouTube đỏ · Facebook xanh dương · TikTok xám · Zalo xanh lá; bỏ click filter trên chip KPI + pie
- Chip Nhân viên đạt: legend **Chưa Xác Minh** (thay Chưa XM)
- KPI flip: bỏ subtitle/hint thừa (chỉ giữ tiêu đề section + nút flip)
- KPI monitor: **Công việc** / **Nhân viên** full-width hàng ngang + **flip card** (thẻ ↔ bảng, preload cả 2 mặt); **Đóng góp nền tảng** tách section riêng; bỏ bảng trùng phía dưới
- Đóng góp nền tảng: **Chart.js** doughnut (tooltip, animation, click slice); `chart.js` + `react-chartjs-2`
- KPI strip: tách **Công việc hoàn thành** | **Nhân viên đạt** (2×2 chip); nền tảng → pie % đóng góp
- Chip Báo cáo: nhãn **Công việc hoàn thành** / **Nhân viên đạt** (thay tỷ lệ khối lượng / tỷ lệ đạt)
- Chip Báo cáo: khôi phục **Đạt/Thiếu/Chưa XM** (số NV-ngày) + dòng `verified/target` + tỷ lệ NV đạt
- Bảng KPI (phòng / NV): click header **sort** Đối tượng · LIKE/SHARE/COMMENT/POST · Cần rà soát (hàng tổng neo trên)
- Chip Tỉ lệ nền tảng: thêm legend **Thiếu** (đồng bộ Báo cáo; segment = 0 vì không so chỉ tiêu)
- Date range picker: 1 tháng + ô ngày nhỏ hơn (popover gọn)
- Checklist: hiện thumbnail ảnh upload (`/evidence/…`); sync nộp minh chứng ưu tiên `image_file` vào activity URL
- KPI cá nhân: bỏ subtitle khoảng ngày / “Chọn ngày…”
- Nhân viên · TK công việc: 4 cột LIKE/SHARE/COMMENT/POST = dot màu (xanh lá FULL · vàng MANUAL_REVIEW · đỏ NO_ACCESS); full-width + Liên kết nhanh dưới
- KPI chip: layout cũ (icon+tên → % → bar); legend tách **Chờ duyệt** / **Không XM** (bỏ số)
- Filter: bỏ nhãn **Kỳ** + wrapper — chip kỳ nằm thẳng trên hàng filter
- KPI cá nhân: chip ngày tô **màu đặc** trùng legend (Đạt/Thiếu/Chờ/trống) — dễ đối chiếu
- Filter kỳ: bỏ **90 ngày**, thêm **Hôm nay** (dateFrom=dateTo=ngày VN hiện tại)
- Nhân viên: **KPI cá nhân** đưa lên ngay dưới filter; strip ngày gọn (dd/MM); click → chi tiết; checklist Công việc ngày bên dưới
- Fix: `EmployeeKpiPanel` (client) đọc filter qua `useSearchParams` — tránh `searchParams.get is not a function` khi serialize từ RSC
- Báo cáo KPI chips: thêm icon LIKE/SHARE/COMMENT/POST (đồng format với Tỉ lệ nền tảng); `MetricIcon` dùng chung với hàng đợi
- Filter: **Phòng** chuyển xuống hàng scope cùng Team / Nhân viên
- Date range picker: portal lịch ra `body` (tránh bị `.filters` overflow cắt)
- Filter kỳ: bỏ chip "Chọn range" — lịch `react-day-picker` nằm cạnh 7/30/90; chọn ngày = custom range
- Filter: kỳ preset 7/30/90 ngày + lịch range; Team/Nhân viên tách hàng riêng
- Chip Báo cáo/tỉ lệ: bỏ dòng `verified/target` (trùng legend Đạt/Thiếu)
- Báo cáo chip: Đạt/Thiếu/Chưa XM đếm theo **chỉ tiêu khối lượng** (verified / thiếu so target / pending+unavailable), không còn đếm người-ngày
- Dải KPI: 2 **section card** riêng — **Báo cáo** (2×2) | **Tỉ lệ** nền tảng (2×2)
- **Xuất File**: neo phải hàng tiêu đề; button outline + icon download, menu CSV/Excel gọn hơn
- Xuất CSV/Excel chuyển lên hàng tiêu đề thành dropdown **Xuất File** (bớt chật filter row)
- Bản ghi chứng cứ: xếp dọc full-width (Tương tác → Bài đăng), hết lệch 2 cột; format giờ VN + màu status
- Bảng KPI: bỏ thanh progress; ô thiếu chỉ tiêu tô cảnh báo (đỏ), chưa XM (vàng), đạt (xanh)
- Nhãn dải KPI: **Báo cáo** / **Số bài đóng góp theo nền tảng**
- Vào Ban điều hành mặc định **pilot=1** (20 người) cho nhẹ; bỏ tick “Chỉ 20 người pilot” mới load full
- Monitor: chip **nền tảng** = % đóng góp khối lượng (không so `min_per_day` từng nền); KPI chỉ tiêu luôn tính đủ nền theo rule — bỏ chọn Zalo không làm tụt % báo cáo
- Monitor: gộp **LIKE/SHARE/COMMENT/POST** + **nền tảng** thành một dải filter chung; bỏ 4 card KPI lớn; URL `metrics=` multi-select; bảng ẩn cột metric tắt
- Checklist: click dòng nhiệm vụ → expand danh sách **đã nộp / ghi nhận** (nền tảng · TK · trạng thái · link); form nộp thêm nằm dưới danh sách
- Checklist: chỉ tiêu là mức tối thiểu (hiện 5/2 nếu vượt); đạt rồi vẫn **Nộp thêm**
- Drill phòng/NV trong bảng KPI dùng **SoftLink** (cùng soft-nav + skeleton như filter)
- Gỡ trang **Chất lượng dữ liệu** (sidebar / import / monitor); `/quality` redirect về `/import`
- Hard reset: popup modal nhập mật khẩu (không dùng `window.prompt`) + kiểm tra API
- Hard reset: preload fixture trước khi xóa; kiểm tra lỗi wipe/seed; UI chờ tới 5 phút + hướng dẫn bấm lại nếu timeout (tránh DB trống sau khi xóa)
- Hàng đợi duyệt: cột **Tài khoản** riêng; cột nhân viên chỉ mã NV
- Hàng đợi duyệt: icon nền tảng + loại/hành động luôn cùng 1 hàng (`nowrap`); mã bài CT dòng dưới
- Hàng đợi duyệt: dòng 1 = nền tảng + loại bài/hành động; dòng 2 = mã bài công ty (nếu có)
- Hàng đợi duyệt: POST có loại bài thì chỉ hiện bóng đèn (bỏ icon POST thừa)
- Hàng đợi duyệt: icon có hint hover; tự phát triển = bóng đèn sáng, chế biến = bóng đèn tắt
- Hàng đợi duyệt: LIKE/SHARE/COMMENT/POST + loại bài + nền tảng đều dùng icon
- Hàng đợi duyệt: cột nộp/nhiệm vụ chỉ còn ngày giờ (bỏ nhãn phụ)
- Hàng đợi duyệt: cột chỉ tiêu tách dòng (metric / loại / bài CT / nền) — hết dính chữ
- Hàng đợi duyệt: cột **Ngày giờ nộp** (`submitted_at`) + **Ngày nhiệm vụ** (`task_date`); nộp tách thời điểm gửi thật khỏi ngày checklist KPI
- Checklist dùng **ngày làm việc = hôm nay (VN) trong khoảng lọc** (không còn `dateTo`); nộp gắn `local_date` ngày checklist + optimistic PENDING ngay trên UI
- Nộp minh chứng: ghi activity `PENDING` + recompute KPI ngay; checklist hiện **PENDING / VERIFIED / REJECTED / UNAVAILABLE**; link dùng text (không bị `type=url` chặn im lặng) + banner lỗi/thành công
- Input link minh chứng: border rõ + focus ring (type=url trước đó thiếu style chung)
- Form nộp trong checklist: layout 2 cột (trái: thông tin + link to dễ dán; phải: vùng ảnh); trang `/submit` cùng pattern ảnh
- Checklist **Công việc ngày**: nút **Nộp** mở form minh chứng ngay dưới nhiệm vụ (không điều hướng `/submit`)
- Rules editor: nút “Lưu & tính lại KPI” dùng `.btn` (trước `bg-accent` không tồn tại → chữ trắng trên nền trắng)
- `/catalog` — Danh mục: môi giới, tài khoản công việc, bài công ty, quy định hiệu lực (sidebar Vận hành)

### Added

- Hard reset fixture: `/api/reset-data` + nút trên **Nhập dữ liệu** (wipe → seed `web/data/*.json` → recompute KPI); uses server client fallback when service role key is empty

### Changed

- Fix nút “Vào Giám sát KPI”: POST `/api/demo-session` trước khi vào `/monitor` (middleware yêu cầu cookie — trước đó redirect về `/`)
- Fix màn đứng yên / không click giám sát: chặn soft-nav lặp cùng URL; content không unmount khi pending (overlay skeleton)
- Pilot mode: dropdown Phòng/Team/NV chỉ còn option có NV pilot; tự bỏ chọn nếu ngoài phạm vi pilot
- Trưởng phòng: ẩn lọc Phòng, khóa `filterDept` = phòng của mình; Team/NV chỉ trong phòng đó
- Nhân viên (broker): ẩn lọc Phòng/Team/NV + pilot; chỉ xem KPI của chính mình (URL scope bị strip)
- Fix bỏ lọc: bỏ redirect ép gắn lại Phòng/NV khi clear; bỏ sync effect ghi đè URL — chip / “Xóa lọc” / “Tất cả” giữ được trạng thái đã xóa
- Filter soft-load: đổi filter giữ filter bar, hiện skeleton KPI content (`PendingNavigation` + `ContentSkeleton`) thay vì giật trắng cả trang
- `withSession()` helper vẫn có trong `filters.ts` (nav reset scope) — sidebar tiếp tục dùng `withFilters`
- Filter bar: skeleton while options load + in-memory cache to avoid empty flash/jank on remount
- Filter cascade: Phòng limits Team/NV; selecting NV auto-fills Phòng+Team; chip clear cascades
- Removed redundant “Chi tiết KPI” strip under the comparison table
- Unified **Giám sát KPI** at `/monitor`: company / department / employee views switch by Phòng & Nhân viên filters (legacy `/company` `/department` `/employee` redirect)
- Searchable filter dropdowns portal above overflow parents so the list is fully visible
- KPI cards compacted to volume % + verified/target + Đạt/Thiếu/Chưa XM; detail strip + POST split sit under the comparison table
- KPI comparison table is full width; side cards sit below it
- Removed the “Sửa quy định” shortcut from the company rules card (edit stays on the catalog)
- Removed the “Đối soát 3 cấp” strip from KPI screens
- Top bar: brand left, clickable role badge right (opens role picker); sidebar only tree menu
- Sidebar tree navigation: expand/collapse branches + collapse whole rail (persisted)
- Platform filter chips use icons + hover labels; hidden on Nhân viên / Danh mục (people lists)
- Evidence review: Trưởng phòng duyệt → ghi event VERIFIED vào nhật ký → recompute KPI (đóng lỗ hổng duyệt không cộng điểm)
- Default date range includes verification days through 2026-12-11
- Filter bar: Phòng / Team / Nhân viên are searchable dropdowns (default “Tất cả”), cascading by selection
- Active scope filters (Phòng/Team/NV) render as chips inside the same filter card — removed separate result strip
- Removed exam-style helper copy ("đề 05", "số liệu minh họa", "dữ liệu giả lập", instructional notes) for a product-like UI
- Platform chips now recompute KPI from raw events when not all platforms selected (was URL-only before)
- Left sidebar navigation (not top nav), grouped: Giám sát KPI / Chứng cứ / Vận hành
- Screens aligned closer to `UI_Guide/*.dc.html`:
  - Role picker 3 cards (`Vai_tro`)
  - Company KPI cards with stacked đạt/thiếu/chưa XM bars + side Chất lượng/Quy định
  - Employee day matrix ✓/✕/? with POST chế biến & tự phát triển columns
  - Quality reason-code table
- Rebuilt IA/UI to match access matrix + `UI_Guide`:
  - Role picker routes to correct home screen by role
  - Shared KPI frame: filters, đối soát 3 cấp, clickable table, export CSV/Excel
  - Visual system: AVI REALTY teal, Inter, gold role pill

### Added

- Screens: `/records`, `/submit`, `/queue`, `/import`, `/quality`, `/audit`
- `SRS/Topic_05_Requirements.md` — Topic 05 requirements
- `web/` Next.js + Supabase MVP (seed, scoring, dashboards, evidence review)
