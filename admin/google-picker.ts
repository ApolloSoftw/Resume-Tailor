type PickerDocument = { id: string; name: string };
type PickerResponse = { action: string; docs?: PickerDocument[] };

type DocsView = {
  setIncludeFolders: (value: boolean) => DocsView;
  setSelectFolderEnabled: (value: boolean) => DocsView;
  setMimeTypes: (value: string) => DocsView;
};

type PickerBuilder = {
  setAppId: (value: string) => PickerBuilder;
  setOAuthToken: (value: string) => PickerBuilder;
  setDeveloperKey: (value: string) => PickerBuilder;
  setTitle: (value: string) => PickerBuilder;
  addView: (view: DocsView) => PickerBuilder;
  setCallback: (callback: (data: PickerResponse) => void) => PickerBuilder;
  build: () => { setVisible: (visible: boolean) => void };
};

declare global {
  interface Window {
    gapi?: { load: (api: string, options: { callback: () => void }) => void };
    google?: {
      picker: {
        Action: { PICKED: string; CANCEL: string };
        ViewId: { FOLDERS: string };
        DocsView: new (viewId: string) => DocsView;
        PickerBuilder: new () => PickerBuilder;
      };
    };
  }
}

function loadPicker() {
  if (window.google?.picker) return Promise.resolve();
  return new Promise<void>((resolve, reject) => {
    const ready = () => {
      if (!window.gapi) {
        reject(new Error("Could not load Google Picker."));
        return;
      }
      window.gapi.load("picker", { callback: () => resolve() });
    };
    if (window.gapi) {
      ready();
      return;
    }
    const script = document.createElement("script");
    script.src = "https://apis.google.com/js/api.js";
    script.async = true;
    script.onload = ready;
    script.onerror = () => reject(new Error("Could not load Google Picker."));
    document.body.appendChild(script);
  });
}

export async function pickDriveFolder(connectionId: string) {
  const response = await fetch(`/api/admin/google/connections/${connectionId}/picker`);
  const data = (await response.json()) as {
    error?: string;
    accessToken?: string;
    pickerApiKey?: string;
    appId?: string;
  };
  if (!response.ok || !data.accessToken || !data.pickerApiKey || !data.appId) {
    throw new Error(data.error || "Could not open Google Drive.");
  }
  await loadPicker();
  const pickerApi = window.google?.picker;
  if (!pickerApi) throw new Error("Could not load Google Picker.");

  return new Promise<{ id: string; name: string } | null>((resolve) => {
    const view = new pickerApi.DocsView(pickerApi.ViewId.FOLDERS)
      .setIncludeFolders(true)
      .setSelectFolderEnabled(true)
      .setMimeTypes("application/vnd.google-apps.folder");
    const picker = new pickerApi.PickerBuilder()
      .setAppId(data.appId as string)
      .setOAuthToken(data.accessToken as string)
      .setDeveloperKey(data.pickerApiKey as string)
      .setTitle("Select a destination folder")
      .addView(view)
      .setCallback((picked) => {
        if (picked.action === pickerApi.Action.PICKED && picked.docs?.[0]) {
          resolve({ id: picked.docs[0].id, name: picked.docs[0].name });
          return;
        }
        if (picked.action === pickerApi.Action.CANCEL) resolve(null);
      })
      .build();
    picker.setVisible(true);
  });
}
