import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  ScrollView,
  Pressable,
} from 'react-native';
import { X, FileText, ShieldCheck } from 'lucide-react-native';
import { colors, radii, spacing, touchTarget, typography } from '../../theme';

export type LegalDocType = 'terms' | 'privacy' | null;

interface LegalDocumentModalProps {
  visible: boolean;
  docType: LegalDocType;
  onClose: () => void;
}

const TERMS_SECTIONS = [
  {
    heading: '1. Không gian khoảnh khắc thân mật',
    body: 'SnapLife được thiết kế dành riêng cho kết nối chân thực giữa bạn và những người bạn thân thiết. Người dùng cam kết chỉ đăng tải hình ảnh, nội dung do chính mình sở hữu và tôn trọng cộng đồng.',
  },
  {
    heading: '2. Ghi chép chi tiêu cá nhân',
    body: 'Các thông tin chi tiêu, tên món ăn và hạn mức ngân sách tháng là công cụ hỗ trợ quản lý tài chính cá nhân. SnapLife không thực hiện giao dịch thanh toán hay giữ tiền của người dùng.',
  },
  {
    heading: '3. Quản lý tài khoản & Chặn người dùng',
    body: 'Bạn có toàn quyền đổi mật khẩu, đăng xuất mọi thiết bị, chặn người dùng không mong muốn hoặc chủ động vô hiệu hóa tài khoản bất kỳ lúc nào trong phần Cài đặt.',
  },
];

const PRIVACY_SECTIONS = [
  {
    heading: '1. Quyền riêng tư bài Snap & Số tiền chi tiêu',
    body: 'Bài Snap chỉ hiển thị cho bạn bè đã kết nối (hoặc nhóm bạn cụ thể / chỉ mình tôi do bạn chọn). Con số chi tiêu trên từng bài luôn được bảo mật riêng cho chính bạn.',
  },
  {
    heading: '2. Vị trí check-in GPS',
    body: 'Tọa độ vị trí chỉ được gắn vào bài Snap khi bạn chủ động nhấn nút lấy vị trí hiện tại. Hệ thống tự động lược bỏ số nhà chi tiết khi chuyển đổi tên đường để bảo vệ không gian riêng tư.',
  },
  {
    heading: '3. Chế độ Tài khoản riêng tư',
    body: 'Khi bật Tài khoản riêng tư trong Cài đặt, hồ sơ của bạn sẽ ẩn khỏi kết quả tìm kiếm mờ của người lạ và chỉ hiển thị khi người tìm nhập chính xác @username của bạn.',
  },
];

export const LegalDocumentModal: React.FC<LegalDocumentModalProps> = ({
  visible,
  docType,
  onClose,
}) => {
  if (!docType) return null;

  const isTerms = docType === 'terms';
  const title = isTerms ? 'Điều khoản sử dụng' : 'Chính sách quyền riêng tư';
  const sections = isTerms ? TERMS_SECTIONS : PRIVACY_SECTIONS;
  const HeaderIcon = isTerms ? FileText : ShieldCheck;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={styles.dismissArea} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.dragHandleWrap}>
            <View style={styles.dragHandle} />
          </View>

          <View style={styles.header}>
            <View style={styles.headerTitleRow}>
              <HeaderIcon color={colors.primary} size={19} />
              <Text style={typography.h3}>{title}</Text>
            </View>
            <TouchableOpacity
              onPress={onClose}
              style={styles.closeBtn}
              accessibilityRole="button"
              accessibilityLabel={`Đóng ${title}`}
              hitSlop={touchTarget.hitSlopSm}
            >
              <X color={colors.textSecondary} size={20} />
            </TouchableOpacity>
          </View>

          <ScrollView contentContainerStyle={styles.body}>
            {sections.map((sec) => (
              <View key={sec.heading} style={styles.sectionBlock}>
                <Text style={styles.sectionHeading}>{sec.heading}</Text>
                <Text style={styles.sectionBody}>{sec.body}</Text>
              </View>
            ))}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: 'flex-end',
  },
  dismissArea: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radii.xl,
    borderTopRightRadius: radii.xl,
    maxHeight: '85%',
    borderWidth: 1,
    borderColor: colors.borderStrong,
    width: '100%',
    maxWidth: 540,
    alignSelf: 'center',
  },
  dragHandleWrap: {
    alignItems: 'center',
    paddingTop: 10,
    paddingBottom: 4,
  },
  dragHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.borderStrong,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: 20,
    paddingRight: 10,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  closeBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    padding: spacing.lg,
    paddingBottom: 36,
    gap: spacing.base,
  },
  sectionBlock: {
    backgroundColor: colors.surfaceLight,
    borderRadius: radii.md,
    padding: spacing.base,
    borderWidth: 1,
    borderColor: colors.border,
  },
  sectionHeading: {
    color: colors.text,
    fontSize: 14.5,
    fontWeight: '700',
    marginBottom: 6,
  },
  sectionBody: {
    color: colors.textSecondary,
    fontSize: 13.5,
    lineHeight: 20,
  },
});
