import type { Metadata } from "next";
import Link from "next/link";
import { MonitorEntryButton } from "@/components/MonitorEntryButton";

export const metadata: Metadata = {
  title: "AVI Realty · Chọn hệ thống",
};

/** Home portal — pick one of the two systems (no role gate here). */
export default function HomePage() {
  return (
    <div className="wrap portal">
      <div className="brand portal-brand">
        AVI REALTY
        <span>Kansas Capital · Công cụ kinh doanh</span>
      </div>
      <div className="tr">
        <h1>Chọn hệ thống</h1>
      </div>

      <div className="portal-grid">
        <section className="portal-card">
          <p className="portal-eyebrow">Đề 05 · Social Media Monitoring</p>
          <h2>Giám Sát Truyền Thông</h2>
          <p className="sub">
            Theo dõi KPI truyền thông của môi giới trên Facebook, TikTok,
            YouTube và Zalo; nộp và duyệt minh chứng.
          </p>
          <ul className="portal-points">
            <li>Giám sát 3 cấp: nhân viên · phòng · toàn hệ thống</li>
            <li>Hàng đợi duyệt minh chứng, quy định chỉ tiêu</li>
            <li>Đổi vai trò ngay tại huy hiệu trên thanh trên</li>
          </ul>
          <div className="portal-actions">
            <MonitorEntryButton />
            <Link
              className="btn o portal-link"
              href="/pitch"
              target="_blank"
              rel="noopener noreferrer"
            >
              Mở thuyết trình mở đầu
            </Link>
          </div>
        </section>

        <section className="portal-card">
          <p className="portal-eyebrow">Đề 01 · Sales Enablement</p>
          <h2>Báo Giá Căn Hộ</h2>
          <p className="sub">
            Tra cứu căn hộ, tính giá sau ưu đãi và tiến độ thanh toán, xuất
            phiếu báo giá PDF theo mẫu.
          </p>
          <ul className="portal-points">
            <li>So sánh 3 phương thức thanh toán trên cùng một căn</li>
            <li>Chặn báo giá căn RESERVED / SOLD</li>
            <li>Sửa chiết khấu, mốc thanh toán — tính lại ngay</li>
          </ul>
          <Link className="btn portal-link" href="/quotation">
            Vào Báo giá căn hộ
          </Link>
        </section>
      </div>
    </div>
  );
}
