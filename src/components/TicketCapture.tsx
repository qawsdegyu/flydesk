import React, { forwardRef, useImperativeHandle, useRef } from 'react';
import ViewShot, { captureRef } from 'react-native-view-shot';
import * as Sharing from 'expo-sharing';

export interface TicketCaptureHandle {
  captureAndShare: (dialogTitle: string) => Promise<void>;
}

interface TicketCaptureProps {
  children: React.ReactNode;
}

export const TicketCapture = forwardRef<TicketCaptureHandle, TicketCaptureProps>(
  ({ children }, ref) => {
    const viewShotRef = useRef<React.ComponentRef<typeof ViewShot>>(null);

    useImperativeHandle(ref, () => ({
      async captureAndShare(dialogTitle: string) {
        const uri = await captureRef(viewShotRef, {
          format: 'png',
          quality: 1,
        });
        const available = await Sharing.isAvailableAsync();
        if (!available) {
          throw new Error('المشاركة غير مدعومة على هذا الجهاز حالياً.');
        }
        await Sharing.shareAsync(uri, {
          mimeType: 'image/png',
          dialogTitle,
        });
      },
    }));

    return (
      <ViewShot ref={viewShotRef} options={{ format: 'png', quality: 1 }}>
        {children}
      </ViewShot>
    );
  }
);
