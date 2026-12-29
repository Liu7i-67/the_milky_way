import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:the_milky_way/main.dart';

void main() {
  testWidgets('未登录时渲染小黄鸭湖面登录页', (WidgetTester tester) async {
    SharedPreferences.setMockInitialValues({});
    await tester.pumpWidget(const MilkyWayApp());
    await tester.pump(const Duration(milliseconds: 300));

    expect(find.text('银河 · 家庭空间'), findsOneWidget);
    expect(find.text('点击登录'), findsOneWidget);
  });
}
