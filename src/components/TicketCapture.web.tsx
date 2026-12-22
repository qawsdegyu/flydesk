import React, { forwardRef, useImperativeHandle } from 'react';
import { Share, View } from 'react-native';

export interface TicketCaptureHandle {
  captureAndShare: (dialogTitle: string) => Promise<void>;
}

interface TicketCaptureProps {
  children: React.ReactNode;
}

export const TicketCapture = forwardRef<TicketCaptureHandle, TicketCaptureProps>(
  ({ children }, ref) => {
    useImperativeHandle(ref, () => ({
      async captureAndShare(dialogTitle: string) {
        await Share.share({
          title: dialogTitle,
          message: `✈️ ${dialogTitle} — https://skydesk.app`,
        });
      },
    }));

    return <View>{children}</View>;
  }
);
