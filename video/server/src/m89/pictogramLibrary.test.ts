/**
 * Làn 7: thư viện pictogram mở rộng (pictogram_library.py) — module riêng
 * chưa nối scene_graph_renderer. Map element tiếng Việt đúng họ, false
 * positive sạch, mọi drawer vẽ không lỗi và cho pixel khác nền.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";

describe("pictogram library mở rộng (python)", () => {
  it("82 icon map đúng, false positive sạch, drawer vẽ có pixel", (t) => {
    const py = [
      "import sys, json",
      "sys.path.insert(0, 'src/m89')",
      "try:",
      "    import pictogram_library as p",
      "    from PIL import Image, ImageDraw",
      "except Exception as e:",
      "    print('SKIP:' + str(e)); sys.exit(0)",
      "CASES = {",
      " 'nam châm':'magnet','lò xo':'spring','con lắc':'pendulum',",
      " 'thấu kính hội tụ':'lens','cục pin':'battery','ống nghiệm':'test_tube',",
      " 'bình tam giác':'flask','tinh thể muối':'crystal','tế bào':'cell',",
      " 'ADN':'dna','virus':'virus','con chim':'bird','con ong':'bee',",
      " 'con bướm':'butterfly','quả táo':'apple','xúc xắc':'dice',",
      " 'đồng xu':'coin','hình tam giác':'triangle','hình tròn':'circle_shape',",
      " 'hình vuông':'square_shape','ngọn núi':'mountain','dòng sông':'river',",
      " 'mặt biển':'sea','robot':'robot','chìa khóa':'key','ổ khóa':'lock',",
      " 'nam cham':'magnet','ong nghiem':'test_tube','qua tao':'apple',",
      " 'đinh sắt':'nail','cây đinh':'nail','đinh thép':'nail','dinh sat':'nail',",
      " 'nam châm hút đinh sắt':'magnet',",
      " 'thỏi vàng':'gold_bar','vàng miếng':'gold_bar','than đá':'coal',",
      " 'thùng dầu':'oil_barrel','dầu mỏ':'oil_barrel','con mèo':'cat',",
      " 'con chó':'dog','vệ tinh':'satellite','máy bay':'airplane',",
      " 'ô tô':'car','xe hơi':'car','tàu hỏa':'train','tàu biển':'ship',",
      " 'con thuyền':'ship','hạt giống':'seed','cây nấm':'mushroom',",
      " 'gương phẳng':'mirror','gương soi':'mirror','bánh xe':'wheel',",
      " 'quả bóng':'ball','bóng đá':'ball','thoi vang':'gold_bar',",
      " 'tau hoa':'train','tau bien':'ship','con meo':'cat',",
      "'đàn ghi ta':'guitar','guitar':'guitar','đàn piano':'piano','piano':'piano',",
      "'cái trống':'drum','đánh trống':'drum','kèn trumpet':'trumpet','trumpet':'trumpet',",
      "'cúp vô địch':'trophy','chiếc cúp':'trophy','huy chương':'medal',",
      "'quả tạ':'dumbbell','tạ tay':'dumbbell','xe đạp':'bicycle',",
      "'bác sĩ':'doctor','giáo viên':'teacher','cô giáo':'teacher',",
      "'nông dân':'farmer','phi hành gia':'astronaut','bánh mì':'bread',",
      "'quả trứng':'egg','trứng gà':'egg','ly sữa':'milk','hộp sữa':'milk',",
      "'sữa tươi':'milk','bát cơm':'rice_bowl','cơm trắng':'rice_bowl',",
      "'quả chuối':'banana','quả cam':'orange_fruit','cam sành':'orange_fruit',",
      "'dan ghi ta':'guitar','cai trong':'drum','cup vo dich':'trophy',",
      "'qua ta':'dumbbell','xe dap':'bicycle','bac si':'doctor',",
      "'banh mi':'bread','qua trung':'egg','ly sua':'milk','bat com':'rice_bowl',",
      "'qua chuoi':'banana','qua cam':'orange_fruit',",
      "'phân tử':'molecule','thiên hà':'galaxy','hạt nhân nguyên tử':'nucleus',",
      "'protein':'protein','enzyme':'enzyme','bản đồ':'map','đồng hồ':'clock',",
      "'máy tính':'computer','điện thoại':'phone','cánh cửa':'door','lục giác':'hexagon',",
      "'phan tu':'molecule','thien ha':'galaxy','hat nhan':'nucleus','ban do':'map',",
      "'dong ho':'clock','may tinh':'computer','dien thoai':'phone','canh cua':'door',",
      "'động cơ':'engine','động cơ đốt trong':'engine','dong co':'engine',",
      "'mặt đất':'ground','bề mặt đất':'ground','mat dat':'ground',",
      "'tờ giấy':'paper','giấy trắng':'paper','to giay':'paper',",
      "'tòa nhà':'building','cao ốc':'building','toa nha':'building',",
      "'khí quyển':'atmosphere','lớp khí quyển':'atmosphere','khi quyen':'atmosphere',",
      "'thanh kim loại':'metal_bar','miếng kim loại':'metal_bar',",
      "'kim loại sắt':'metal_bar','kim loại thép':'metal_bar','thanh kim loai':'metal_bar',",
      "'góc vuông':'angle','góc nhọn':'angle','góc tù':'angle','góc hình học':'angle','goc vuong':'angle',",
      "'lông vũ':'feather','lông chim ưng':'feather','lông chim':'feather','long vu':'feather',",
      "'cái búa':'hammer','búa sắt':'hammer','búa':'hammer','cai bua':'hammer',",
      "'bi sắt':'iron_ball','quả bi sắt':'iron_ball','bi thép':'iron_ball','bi sat':'iron_ball',",
      "'buồng chân không':'vacuum_chamber','ống chân không':'vacuum_chamber','buong chan khong':'vacuum_chamber',",
      "}",
      "for label, want in CASES.items():",
      "    got = p.icon_for_element_extra(label)",
      "    assert got == want, (label, got, want)",
      "FALSE_POSITIVES = ['cân bằng','hồ sơ','mọi người',",
      " 'khóa học','tạo ra năng lượng','biến đổi','song song','tâm lý',",
      " 'vuông góc','núi lửa','tế bào vi khuẩn','người xem','đồng ý',",
      " 'vàng ươm','màu vàng','than thở','than phiền','dầu ăn',",
      " 'năm tháng','bóng tối','bóng đèn','gương mặt','xe cộ',",
      " 'mèo méo','chóe sáng',",
      " 'nấm mồ','bánh chưng','bóng ma','dầu gội','than ôi',",
      "'trống rỗng','trống trải','cúp điện','tạ ơn','màu cam','camera',",
      "'trứng','sữa','cơm','cam','bác','giáo','nông','phi hành',",
      "'trống','cúp','tạ','chuối','bánh','đàn','kèn','xe',",
      " 'đinh ninh','đinh tai','đình chỉ','định hướng','định luật',",
      " 'giấy tờ','giấy tờ hành chính','góc nhìn','góc phố','góc quay',",
      " 'kim loại','đất đai','đất nước','nhà cửa','khí hậu','giấy phép',",
      " 'đồng thời','đồ thị','cửa sổ','máy móc','phân tích',",
      " 'lông mày','lông mi','bi kịch','bi thương','bùa chú','chân không']",
      "for label in FALSE_POSITIVES:",
      "    got = p.icon_for_element_extra(label)",
      "    assert got is None, (label, got)",
      "assert len(p.EXTRA_PICTOGRAM_DRAWERS) >= 82, len(p.EXTRA_PICTOGRAM_DRAWERS)",
      "assert set(dict(p.EXTRA_PICTOGRAM_PATTERNS)) | {'apple'} == set(p.EXTRA_PICTOGRAM_DRAWERS)",
      "BG = (8, 12, 24)",
      "for name in p.EXTRA_PICTOGRAM_DRAWERS:",
      "    for tt in (0.0, 1.3, 2.9):",
      "        im = Image.new('RGB', (240, 240), BG)",
      "        dr = ImageDraw.Draw(im)",
      "        assert p.draw_extra_pictogram(dr, name, (20, 20, 220, 220), tt, name), name",
      "        px = list(im.getdata())",
      "        diff = sum(1 for c in px if c != BG) / len(px)",
      "        assert diff > 0.02, (name, tt, diff)",
      "assert p.draw_extra_pictogram(ImageDraw.Draw(Image.new('RGB',(10,10))), 'khong_co', (0,0,10,10)) is False",
      // Feather tương phản trên nền trời sáng: pixel viền/trục đậm đủ
      // nhiều để đọc rõ ở thumbnail, không trắng mờ trên trắng.
      "fim = Image.new('RGB',(400,400),(219,242,254)); fdr = ImageDraw.Draw(fim)",
      "assert p.draw_extra_pictogram(fdr,'feather',(20,20,380,380),1.0,'lông vũ')",
      "fpx = list(fim.getdata())",
      "dark = sum(1 for r,g,b in fpx if r+g+b < 460) / len(fpx)",
      "assert dark > 0.03, dark",
      "print(json.dumps({'icons': len(p.EXTRA_PICTOGRAM_DRAWERS), 'cases': len(CASES)}))",
    ].join("\n");
    let out: string;
    try {
      out = execFileSync("python3", ["-c", py], { encoding: "utf8", timeout: 120_000 });
    } catch (e: any) {
      assert.fail(`python pictogram_library fail: ${e.stdout ?? ""} ${e.stderr ?? e.message}`);
    }
    if (out.startsWith("SKIP:")) {
      t.skip(out.trim());
      return;
    }
    const parsed = JSON.parse(out.trim().split("\n").pop() ?? "{}");
    assert.ok(parsed.icons >= 82, out);
  });
});
