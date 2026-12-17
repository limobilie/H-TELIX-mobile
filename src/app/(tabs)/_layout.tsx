import { Tabs } from "expo-router/js-tabs";
import { TabBar } from "@/components/navigation/TabBar";
import { colors } from "@/theme";

export default function TabsLayout() {
  return (
    <Tabs
      tabBar={(props) => <TabBar {...props} />}
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.background } }}
    >
      <Tabs.Screen name="index" />
      <Tabs.Screen name="reel" />
      <Tabs.Screen name="hotels" />
      <Tabs.Screen name="notifications" />
      <Tabs.Screen name="profil" />
    </Tabs>
  );
}
