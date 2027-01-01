# Giai đoạn 7 — Cử chỉ, chuyển động & hiệu năng cảm nhận

[← Quay lại Master Plan](../IMPLEMENTATION_PLAN.md) | [← Giai đoạn 6: Đối xứng API](./phase-06-api-parity-and-mock-removal.md)

> Ngày lập: 2027-01-01. Nhánh `fix/M-022-i18n-and-device-qa`.
> Nguồn: phản hồi người dùng "app lag, phải lướt ở rìa, lướt ở giữa nội dung không được".

---

## 1. Nguyên tắc

1. **Vuốt được ở đâu có nội dung.** Chạm vào card, hàng hay khoảng trống đều vuốt được, không cần tìm rìa màn hình.
2. **Một hướng, một nghĩa.** Dọc = cuộn. Ngang = mục kế tiếp của chính vùng đó (cột, tab, tháng). Vùng đã cuộn ngang sẵn (chip, Gantt) luôn được ưu tiên hơn cử chỉ bao ngoài.
3. **Cử chỉ không thay thế nút.** Mọi thao tác vuốt đều có nút bấm tương đương cho trình đọc màn hình.
4. **Chuyển động chạy trên UI thread**, 150–280 ms, tự tắt khi hệ thống bật "giảm chuyển động".
5. **Không render lại thứ không đổi.** Hàng/card được memo, callback ổn định.

---

## 2. Phát hiện

### Vuốt bị chặn hoặc không có

| Mã | Vấn đề | Vị trí |
|---|---|---|
| **G-01** | Bảng Kanban: `scrollToOffset(animated: false)` chạy mỗi khi đổi cột, cắt ngang cú cuộn đang chạy | `kanban-board-view.tsx` |
| **G-02** | Chi tiết task: 4 tab chỉ bấm được, không vuốt | `task-detail-shell.tsx` |
| **G-03** | Lịch: đổi tháng/tuần chỉ bằng nút 34 px | `board-calendar-view.tsx` |
| **G-04** | Danh sách/Timeline: không vuốt sang kiểu xem kế bên | `board-workspace-screen.tsx` |
| **G-05** | Bottom sheet có thanh kéo nhưng **không kéo được** | `bottom-sheet-shell.tsx` |
| **G-06** | Màn hình con chỉ quay lại bằng vuốt rìa | các `_layout.tsx` |
| **G-07** | Xem ảnh: pinch/pan nằm trong `Modal` không có gesture root nên không chạy trên Android; % zoom không cập nhật | `attachment-lightbox-modal.tsx` |
| **G-08** | Backlog: chỉ kéo được bằng tay cầm 24 px | `backlog-reorder-list.tsx` |
| **G-09** | Backlog: thẻ xung quanh không dạt ra và thẻ rơi sai chỗ, vì chỉ giữ được chiều cao của hàng đo sau cùng; nháy một khung hình khi thả | `backlog-reorder-list.tsx` |
| **G-10** | Lịch: vùng trống dưới danh sách thẻ trong ngày không nhận vuốt | `board-calendar-view.tsx` |

### Giật, lag

| Mã | Vấn đề | Vị trí |
|---|---|---|
| **P-01** | Card Kanban không memo, callback tạo mới mỗi render → một thay đổi nhỏ vẽ lại mọi card của mọi cột | `kanban-board-view.tsx`, `board-workspace-screen.tsx` |
| **P-02** | `useQueries` trả mảng mới mỗi render → gộp/lọc/sắp xếp lại toàn bộ task | `board-workspace-screen.tsx` |
| **P-03** | Gõ tìm kiếm lọc đồng bộ toàn bảng theo từng phím | `board-workspace-screen.tsx` |
| **P-04** | Chọn 1 hàng ở Danh sách vẽ lại mọi hàng | `board-list-view.tsx` |
| **P-05** | Hàng thông báo không memo, mỗi hàng mang một `Swipeable` | `notification-center-screen.tsx` |
| **P-06** | `useDevFlowTheme` đăng ký 3 store + tạo theme dự phòng trong **mọi** Text/Icon | `theme-provider.tsx` |
| **P-07** | Tab ẩn vẫn render khi store đổi | `(tabs)/_layout.tsx` |
| **P-08** | Nền mờ trượt theo sheet, trông nặng và giật | `bottom-sheet-shell.tsx` |
| **P-09** | Quay về Bảng từ Kế hoạch/Báo cáo/Tự động hóa dựng thêm một Bảng mới chồng lên Bảng cũ: chậm, mất vị trí cuộn, thừa bước back | `use-agile-board-context.ts` |
| **P-10** | Mở Kế hoạch dựng toàn bộ backlog trong một lần render | `backlog-reorder-list.tsx` |
| **P-11** | Lịch dựng mọi thẻ của ngày đang chọn | `board-calendar-view.tsx` |
| **P-12** | Đổi kiểu xem (Kanban, Danh sách, Tiến độ, Lịch): nút không sáng cho tới khi dựng xong cả nội dung | `board-workspace-screen.tsx` |

### Tiện dụng, rõ ràng

| Mã | Vấn đề |
|---|---|
| **U-01** | Nút/chip 28–36 px không có `hitSlop`, khó bấm trúng |
| **U-02** | Danh sách, Lịch, Timeline không kéo xuống để làm mới |
| **U-03** | Nhiều nút không có phản hồi khi nhấn |
| **U-04** | Banner, thanh chọn nhiều hiện ra đột ngột |
| **U-05** | Hộp thoại dài tràn màn hình, không cuộn được |
| **U-06** | Số liệu giả khi đang tải: "0 thẻ" ở Lịch, "0 thành viên · 0 bảng" ở Không gian |

---

## 3. Triển khai

### Đợt 1 — Nền tảng dùng chung
- [x] `SwipeNavigator`: vuốt ngang trên nội dung để sang mục trước/sau; nội dung trượt vào theo hướng (G-02, G-03, G-04)
- [x] `SwipeBackLayout`: vuốt phải ở bất kỳ đâu để quay lại màn hình con (G-06)
- [x] `BottomSheetShell`: kéo xuống để đóng, nền mờ dần tách khỏi sheet (G-05, P-08)
- [x] `useStableCallback`, rút gọn `useDevFlowTheme` (P-01, P-06)

### Đợt 2 — Áp dụng theo màn hình
- [x] Kanban: bỏ cuộn cưỡng bức, tách `KanbanColumn`/`KanbanTaskCard` có memo, windowing, pill tự cuộn (G-01, P-01)
- [x] Workspace: `combine` cho `useQueries`, hoãn lọc khi gõ (P-02, P-03)
- [x] Danh sách, Lịch, Timeline, Chi tiết task (G-02..04, P-04, U-02)
- [x] Trung tâm thông báo, backlog, xem ảnh (P-05, G-07, G-08, G-09)
- [x] Lịch: vuốt cả trên vùng trống, hiện 12 thẻ mỗi lần kèm nút "Xem thêm" (G-10, P-11)
- [x] Đổi kiểu xem: nút sáng ngay, nội dung dựng sau bằng `useDeferredValue` (P-12)
- [x] Điều hướng bảng: quay về Bảng đang mở (`dismissTo`), backlog dựng 10 hàng đầu rồi phần còn lại (P-09, P-10)
- [x] Chuyển cảnh Stack/Tabs, đóng băng tab ẩn (P-07)

### Đợt 3 — Tiện dụng
- [x] Mở rộng vùng chạm, phản hồi nhấn, hiệu ứng banner, hộp thoại cuộn được (U-01, U-03..05)
- [x] `Pressable` dùng chung làm mờ khi nhấn; `usePullRefresh` cho vòng xoay làm mới chỉ theo cú kéo tay (U-02, U-03)
- [x] Ẩn số liệu cho tới khi có dữ liệu (U-06)

### Đợt 4 — Kiểm chứng
- [x] `typecheck`, `lint`, `test`, `expo export` Android + Web
- [x] Emulator Android: vuốt bắt đầu **trên nội dung** ở Kanban, Lịch, Chi tiết task, sheet, màn hình con; Dark + Light

### Kết quả đo

Emulator `devflow_qa` (Android, x86_64), **bundle dev**, 54 thẻ, cùng kịch bản. Bản release nhanh hơn nhiều; chỉ dùng để so trước/sau.

| Thao tác | Trước | Sau |
|---|---|---|
| Khung hình Kanban khi cuộn/vuốt, p50 · p90 · p99 | 24 · 36 · 48 ms | 17–18 · 18–28 · 32–36 ms |
| Mở Kế hoạch (chạm → có nội dung) | ~4,7 s | 1,2–1,5 s |
| Quay về Bảng (chạm → có nội dung) | 2,2–2,9 s | ~1 s |
| Chạm "Lịch" → nút sáng | ~2,3 s (cùng lúc với nội dung) | ngay khi chạm |

Mở nội dung Lịch từ Kanban vẫn mất 1–2,3 s trên bundle dev, 0,6–1,2 s khi app tải bundle production.

Chỉ số "janky frames" mới của Android gần như không đổi (17% → 16–21%); cần đo lại trên bản release.

---

## 4. Ngoài phạm vi

- Chi tiết công việc và AI Chat không đóng bằng vuốt phải: đây là màn hình modal, vuốt sẽ bỏ qua bước hỏi lưu bản nháp.
- Kéo thả card giữa các cột Kanban: cần thiết kế riêng; hiện đổi cột bằng nhấn giữ → "Chuyển cột".
- Đo trên thiết bị thật và iOS: người dùng tự kiểm tra sau.
