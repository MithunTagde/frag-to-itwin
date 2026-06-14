/*---------------------------------------------------------------------------------------------
 * Copyright (c) Bentley Systems, Incorporated. All rights reserved.
 * See LICENSE.md in the project root for license terms and full copyright notice.
 *--------------------------------------------------------------------------------------------*/

import React, { useContext, useEffect } from "react";
import { useNavigate } from "react-router-dom";

import { ITwinViewerApp } from "../../app/ITwinViewerApp";
import { SettingsContext } from "../../services/SettingsContext";
import Home from "../home/Home";

export const HomeRoute = () => {
  const navigate = useNavigate();
  const userSettings = useContext(SettingsContext);

  useEffect(() => {
    // must be initialized here (child of the Router) in order to use the navigate function
    ITwinViewerApp.initializeMenuListeners(navigate, userSettings.addRecent);
  }, [navigate, userSettings]);

  useEffect(() => {
    const openConfiguredSnapshot = async () => {
      const config = await ITwinViewerApp.ipcCall.getConfig();
      const snapshotName = config.snapshotName;

      if (!snapshotName) {
        return;
      }

      await userSettings.addRecent(snapshotName);
      await navigate("/viewer", { state: { filePath: snapshotName } });
    };

    void openConfiguredSnapshot();
  }, [navigate, userSettings]);

  return <Home />;
};
