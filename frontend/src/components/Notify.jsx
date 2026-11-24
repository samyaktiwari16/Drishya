
import { Toaster } from "sonner";

function Notification() {
  return (
    <>
      <Toaster
        position="bottom-right"
        richColors
        closeButton
        duration={3000}
      />

    </>
  );
}

export default Notification;