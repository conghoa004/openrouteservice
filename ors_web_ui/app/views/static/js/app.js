import { AppState } from "./models/AppState.js";
import { OrsApiModel } from "./models/OrsApiModel.js";
import { MapView } from "./views/MapView.js";
import { SidebarView } from "./views/SidebarView.js";
import { InspectorView } from "./views/InspectorView.js";
import { AppController } from "./controllers/AppController.js";

document.addEventListener("DOMContentLoaded", () => {
  const initialBaseUrl = document.getElementById("ors-base-url").value;

  const state = new AppState(initialBaseUrl);
  const apiModel = new OrsApiModel();
  const mapView = new MapView("leaflet-map");
  const sidebarView = new SidebarView();
  const inspectorView = new InspectorView();

  const controller = new AppController(state, apiModel, mapView, sidebarView, inspectorView);
  controller.init();
});
