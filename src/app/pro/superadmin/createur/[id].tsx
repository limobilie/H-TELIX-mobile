import { useLocalSearchParams } from "expo-router";
import { RefreshControl, ScrollView } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { FicheCreateurCR } from "@/components/superadmin/createurs/Createurs";
import { ActionsCR, useCR } from "@/components/superadmin/createurs/Kit";
import { EcranSuperadmin } from "@/components/superadmin/Commun";
import { colors } from "@/theme";

/** Fiche créateur — drawer FicheCreateur de web/app/superadmin/createurs, en écran. */
export default function FicheCreateurSuperadmin() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const q = useCR<unknown>(`?id=${id}`, Boolean(id));

  return (
    <EcranSuperadmin titre="Fiche créateur" chargement={q.isLoading} erreur={q.error} onReessayer={() => q.refetch()}>
      <ActionsCR>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 32 }}
          refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => { q.refetch(); }} tintColor={colors.white} />}
        >
          {id ? <FicheCreateurCR id={id} /> : null}
        </ScrollView>
      </ActionsCR>
    </EcranSuperadmin>
  );
}
