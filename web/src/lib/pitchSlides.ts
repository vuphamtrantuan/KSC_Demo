/**
 * Opening pitch deck content — converted from
 * `data/AVI Giám sát – Thuyết trình mở đầu demo.pdf`.
 */

/** One pain row: nhóm · vấn đề · hậu quả (full text, not summarized). */
export type PitchPainRow = {
  group: string;
  issue: string;
  consequence: string;
};

/** Audience section: nhu cầu + full pain list for that role. */
export type PitchAudienceGroup = {
  audience: string;
  want: string;
  currentPain: string;
  pains: PitchPainRow[];
};

export type PitchBlock =
  | { type: "lead"; text: string }
  | { type: "quote"; text: string }
  | { type: "metrics"; items: { label: string; value: string; note?: string }[] }
  | { type: "table"; headers: string[]; rows: string[][] }
  | { type: "columns"; items: { title: string; body: string }[] }
  | { type: "flow"; steps: { title: string; body: string }[] }
  | { type: "audiencePains"; groups: PitchAudienceGroup[] }
  | {
      type: "solution";
      eyebrow: string;
      title: string;
      body?: string;
      pros?: string;
      cons?: string;
    }
  | {
      type: "approaches";
      items: {
        eyebrow: string;
        title: string;
        flow: string;
        pros: string;
        cons: string;
        badge?: string;
      }[];
    };

export type PitchSlide = {
  id: string;
  kind: "cover" | "content" | "thanks";
  title: string;
  subtitle?: string;
  blocks: PitchBlock[];
};

/** Full deck shown at `/pitch`. */
export const PITCH_SLIDES: PitchSlide[] = [
  {
    id: "cover",
    kind: "cover",
    title: "AVI Giám sát",
    subtitle: "Sổ cái hoạt động truyền thông của đội ngũ môi giới",
    blocks: [],
  },
  {
    id: "problem",
    kind: "content",
    title: "Bài toán",
    blocks: [
      {
        type: "lead",
        text: "AVI Realty cần giám sát hoạt động truyền thông kinh doanh của môi giới: tương tác bài công ty (like / share / comment), chế biến nội dung công ty thành bài mới, hoặc tự đăng bài phục vụ kinh doanh — rồi đối chiếu với chỉ tiêu có cấu hình được.",
      },
      {
        type: "columns",
        items: [
          {
            title: "Nền tảng",
            body: "Facebook · TikTok · YouTube · Zalo. Múi giờ Asia/Ho_Chi_Minh (+07).",
          },
          {
            title: "Ba cấp",
            body: "Nhân viên → Phòng → Toàn hệ thống. Mỗi cấp truy ngược được về bản ghi / minh chứng.",
          },
          {
            title: "Quy mô",
            body: "Pilot 20 môi giới / 2 phòng → mở rộng 200 môi giới / 10 phòng. Chỉ tiêu và khung giờ đổi được, tính lại theo phiên bản quy định.",
          },
        ],
      },
      {
        type: "lead",
        text: "Bốn chỉ tiêu độc lập mỗi ngày (không bù trừ giữa chỉ tiêu hay giữa người):",
      },
      {
        type: "metrics",
        items: [
          { label: "LIKE", value: "≥ 2", note: "cả ngày · gộp mọi nền tảng" },
          { label: "SHARE", value: "≥ 1", note: "cả ngày · gộp mọi nền tảng" },
          { label: "COMMENT", value: "≥ 1", note: "cả ngày · gộp mọi nền tảng" },
          {
            label: "POST",
            value: "≥ 2",
            note: "1 chế biến 08:00–10:00 · 1 tự phát triển 19:00–21:00",
          },
        ],
      },
      {
        type: "quote",
        text: "Giá trị nằm ở độ tin cậy của số liệu, không phải ở dashboard.",
      },
    ],
  },
  {
    id: "audiences",
    kind: "content",
    title: "Nhu cầu và nỗi đau theo đối tượng",
    blocks: [
      {
        type: "lead",
        text: "Mỗi đối tượng: việc muốn làm, nỗi đau hiện tại, và đầy đủ pain point hệ thống thuộc nhóm đó.",
      },
      {
        type: "audiencePains",
        groups: [
          {
            audience: "Môi giới",
            want: "Biết hôm nay còn thiếu gì, chứng minh mình đã làm",
            currentPain:
              "Nộp ảnh vào nhóm chat, không biết đã được ghi nhận chưa, bị hỏi lại",
            pains: [
              {
                group: "Dữ liệu thiếu",
                issue: "Không đọc được, hoạt động chỉ tự khai",
                consequence: "Phạt nhầm người đã làm",
              },
              {
                group: "Thời gian",
                issue: "Giờ nộp khác giờ thực hiện, bài ngoài khung giờ",
                consequence: "Sai ngày, sai trạng thái đúng giờ",
              },
              {
                group: "Nộp trùng, gian lận",
                issue: "Đổi link, đổi tham số, ảnh cắt, mượn ảnh",
                consequence: "Một việc tính nhiều lần",
              },
            ],
          },
          {
            audience: "Trưởng phòng",
            want: "Biết ai cần nhắc, ai cần hỗ trợ",
            currentPain:
              "Cuối ngày mới biết, phải tự đếm, dễ cãi vã vì không có căn cứ",
            pains: [
              {
                group: "Dữ liệu bẩn",
                issue: "Trùng sự kiện, sai tài khoản, sai nguồn",
                consequence: "Đếm ảo, ai cũng «đạt»",
              },
              {
                group: "Tổng hợp",
                issue: "Người vượt bù người thiếu, chỉ tiêu bù chỉ tiêu",
                consequence: "Số tổng đẹp nhưng che vấn đề",
              },
              {
                group: "Quy mô",
                issue: "20 người rồi 200 người, 800 tài khoản",
                consequence: "Làm thủ công không mở rộng được",
              },
            ],
          },
          {
            audience: "Ban điều hành / Marketing",
            want: "Biết nội dung công ty có lan tỏa không, phòng nào hiệu quả",
            currentPain:
              "Số liệu rời rạc, không so sánh được giữa các phòng",
            pains: [
              {
                group: "Quy định đổi liên tục",
                issue: "Chỉ tiêu và khung giờ đổi bất kỳ lúc nào",
                consequence:
                  "Các kết quả của lịch sử bị xáo trộn, thành tích bị thay đổi theo thời điểm quy định ban hành, gây tranh cãi",
              },
              {
                group: "Pháp lý, đạo đức",
                issue: "Không đọc nội dung riêng tư, không thu mật khẩu",
                consequence: "Giám sát vượt quyền",
              },
            ],
          },
        ],
      },
    ],
  },
  {
    id: "solve",
    kind: "content",
    title: "Vấn đề thật và cách giải quyết",
    blocks: [
      {
        type: "table",
        headers: ["Vấn đề", "Tại sao nghiêm trọng", "Hướng giải quyết", "Đánh đổi"],
        rows: [
          [
            "Không tin số. Cùng một hoạt động có thể được ghi nhiều lần hoặc ghi sai người",
            "Quản lý và môi giới tranh cãi, hệ thống mất uy tín",
            "Mỗi hoạt động có khóa nhận diện (người + bài + loại + ngày; nền tảng + ID bài). Nhập lại thì cập nhật, không thêm mới",
            "Cần chuẩn hóa link và ID bài, tốn công ở nền tảng đổi định dạng URL",
          ],
          [
            "Nền tảng không cho đọc hết. Có tài khoản không có quyền, có hoạt động chỉ tự khai",
            "Phạt nhầm người đã làm, môi giới mất niềm tin",
            "Ba trạng thái: Đạt, Thiếu chắc chắn, Chưa xác minh. Chưa xác minh không bị tính là vi phạm",
            "Báo cáo phức tạp hơn, phải giải quyết các khiếu nại và truy vết được",
          ],
          [
            "Gian lận. Dùng lại ảnh, nộp lại link bằng nhiều dạng, mượn ảnh người khác",
            "Một việc tính nhiều lần, người quản lý phải kiểm tra hoặc nhớ bài cũ",
            "Chuẩn hóa link, băm ảnh, đối chiếu chủ tài khoản. Khi nghi ngờ thì chuyển người duyệt, không tự kết luận",
            "Cần người duyệt, nên phải giữ hàng đợi ngắn",
          ],
          [
            "Quy định thay đổi. Chỉ tiêu và khung giờ đổi theo chiến dịch",
            "Kết quả lịch sử bị xáo trộn, thành tích đổi theo thời điểm quy định ban hành, gây tranh cãi",
            "Quy định là dữ liệu có phiên bản và ngày hiệu lực. Tính lại theo quy định đúng thời điểm",
            "Phải quyết định quy định mới có áp dụng ngược không",
          ],
          [
            "Người vượt chỉ tiêu che người thiếu. Số tổng đẹp nhưng thực tế không đạt chỉ tiêu",
            "Quản lý nhìn tổng, bỏ sót người cần hỗ trợ",
            "Luôn hiển thị tỷ lệ khối lượng cạnh số người cần rà soát. Không bù trừ giữa người hay giữa chỉ tiêu",
            "Dashboard đông thông tin hơn, luồng truy vết cần chính xác hơn",
          ],
          [
            "Giám sát gây phản kháng. Môi giới thấy bị theo dõi",
            "Họ đối phó hoặc phản đối, hệ thống bị bỏ",
            "Môi giới xem được dữ liệu của chính mình trước khi quản lý xem, có đường khiếu nại và bổ sung chứng cứ",
            "Nên thiết kế thêm luồng khiếu nại và truy vết chính xác",
          ],
          [
            "Riêng tư và pháp lý. Dữ liệu cá nhân và tài khoản mạng xã hội",
            "Rủi ro pháp lý và uy tín",
            "Chỉ dùng tài khoản công việc có đồng ý, không đọc nội dung riêng tư, không thu mật khẩu, phân quyền theo vai trò",
            "Mất một phần khả năng giám sát, cần đối chiếu quy định bảo vệ dữ liệu cá nhân với pháp chế",
          ],
          [
            "Chạy theo số lượng. Spam like hoặc đăng bài cho đủ chỉ tiêu",
            "Chỉ tiêu bị bóp méo, chất lượng nội dung giảm",
            "Chỉ tiêu phản ánh hành vi mong muốn, và có chỉ số chất lượng (nội dung phục vụ kinh doanh, bài nguồn hợp lệ)",
            "Chất lượng khó đo tự động, cần người rà soát mẫu",
          ],
        ],
      },
    ],
  },
  {
    id: "sipoc",
    kind: "content",
    title: "SIPOC",
    blocks: [
      {
        type: "table",
        headers: [
          "S · Nhà cung cấp",
          "I · Đầu vào",
          "P · Quy trình",
          "O · Đầu ra",
          "C · Người dùng",
        ],
        rows: [
          [
            "Marketing",
            "Bài công ty",
            "1 Nạp, bỏ trùng",
            "KPI ba cấp",
            "Môi giới",
          ],
          [
            "Quản lý",
            "Chỉ tiêu, khung giờ",
            "2 Kiểm tra nguồn, giờ",
            "Danh sách cần rà soát",
            "Trưởng phòng",
          ],
          [
            "Các nền tảng",
            "Nhật ký hoạt động",
            "3 Xác thực minh chứng",
            "Báo cáo Excel, CSV",
            "Ban điều hành",
          ],
          [
            "Môi giới",
            "Link và ảnh minh chứng",
            "4 Quản lý duyệt",
            "Nhật ký truy vết",
            "",
          ],
          ["", "", "5 Tính KPI ba cấp", "", ""],
        ],
      },
    ],
  },
  {
    id: "idea-tradeoffs-principles",
    kind: "content",
    title: "Ý tưởng · Giải pháp · Nguyên tắc",
    blocks: [
      {
        type: "quote",
        text: "Mọi con số truy ngược được đến một bản ghi.",
      },
      {
        type: "flow",
        steps: [
          {
            title: "Sổ cái",
            body: "Ghi từng hoạt động kèm nguồn và chứng cứ.",
          },
          {
            title: "KPI",
            body: "Tự tính từ sổ cái, đồng bộ các dữ liệu ngoài hệ thống.",
          },
          {
            title: "Ba cấp",
            body: "Nhân viên < Phòng < Ban Quản Lý.",
          },
        ],
      },
      {
        type: "table",
        headers: ["Quyết định", "Hướng đề xuất", "Ưu", "Đánh đổi"],
        rows: [
          [
            "Lấy dữ liệu",
            "Kết hợp: API khi có, nộp link và ảnh khi không",
            "Phủ hợp cả hai trường hợp",
            "Hai đường vào, một bộ chống trùng chung",
          ],
          [
            "Xác thực",
            "Quy tắc cứng làm lõi, AI chỉ gợi ý",
            "Người duyệt quyết định cuối, truy vết được",
            "Thêm một lớp phải bảo trì",
          ],
          [
            "Trạng thái",
            "Ba trạng thái: Đạt, Thiếu chắc chắn, Chưa xác minh",
            "Công bằng, không phạt nhầm",
            "Báo cáo phức tạp hơn, phải giải thích mẫu số",
          ],
        ],
      },
      {
        type: "columns",
        items: [
          {
            title: "Nguyên tắc 1",
            body: "Sự kiện và số liệu tách khỏi kết luận. Sổ cái chỉ ghi điều đã xảy ra. KPI và trạng thái được thay đổi dựa trên quy định, không sửa dữ liệu gốc hoặc lưu trữ.",
          },
          {
            title: "Nguyên tắc 2",
            body: "Ưu tiên hành động thay vì trình bày số liệu. Hệ thống phải đưa ra thông tin dẫn đến quyết định tiếp theo, không trình bày thông tin vô nghĩa, không thể kết luận và hành động.",
          },
          {
            title: "Nguyên tắc 3",
            body: "Con người có quyền quyết định cuối cùng. Hệ thống, AI Assistants hoặc bộ quy tắc chỉ cảnh báo và gợi ý. Quyết định cuối cùng là của con người, có lý do và có nhật ký.",
          },
        ],
      },
    ],
  },
  {
    id: "approaches",
    kind: "content",
    title: "Ba phương án tiếp cận",
    blocks: [
      {
        type: "approaches",
        items: [
          {
            eyebrow: "Giải pháp 1",
            title: "Web app tự build, bot + AI",
            flow: "Môi giới → Bot → Web app (Sổ cái, KPI ba cấp, Duyệt và nhật ký); khối AI gợi ý nối vào web app.",
            pros: "Làm chủ sổ cái / KPI / duyệt và nhật ký; AI chỉ gợi ý, người quyết định cuối; không phụ thuộc SaaS quản lý theo số users.",
            cons: "Phải tự build và bảo trì bot + web app; chi phí phát triển và vận hành nội bộ.",
            badge: "Chi phí hạ tầng và bảo trì",
          },
          {
            eyebrow: "Giải pháp 2",
            title: "Kết nối công cụ đang dùng với công cụ quản lý tập trung",
            flow: "Excel, Google Drive, Zalo/Facebook → Workflows → Jira/Trello, Notion/Airtable, Dashboard.",
            pros: "Người dùng không cần thay đổi thói quen hàng ngày, chỉ học thêm công cụ mới nhanh chóng.",
            cons: "Tốn chi phí khi scale vì các bên này bán SaaS theo số users.",
            badge: "SaaS tính theo số users",
          },
          {
            eyebrow: "Giải pháp 3",
            title: "Central AI assistant + AI to UI",
            flow: "Lõi AI ở giữa nối Zalo, Facebook, Excel/Drive, Web app; bên dưới Admin dashboard (theo dõi, khắc phục).",
            pros: "Giống giải pháp 2, nhưng không cần chi phí SaaS Management bên thứ ba (AI phụ trách).",
            cons: "Chi phí AI rất lớn vì hầu như các công việc đều qua AI.",
            badge: "Chi phí AI Agent và APIs",
          },
        ],
      },
    ],
  },
  {
    id: "thanks",
    kind: "thanks",
    title: "Thank you",
    subtitle: "AVI Giám sát · Sổ cái hoạt động truyền thông",
    blocks: [],
  },
];
