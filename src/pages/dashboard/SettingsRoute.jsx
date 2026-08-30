import { useOutletContext } from 'react-router-dom';
import SettingsTab from '../../components/SettingsTab';

export default function SettingsRoute() {
  const { settings } = useOutletContext();

  return (
    <SettingsTab
      theme={settings.theme}
      setTheme={settings.setTheme}
      language={settings.language}
      setLanguage={settings.setLanguage}
      handleSavePreferences={settings.handleSavePreferences}
    />
  );
}
