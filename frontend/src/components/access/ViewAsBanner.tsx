import { AnimatePresence, motion } from "framer-motion";
import { Eye, LogOut } from "lucide-react";
import { useNavigate } from "react-router-dom";

import { useSession } from "@/components/access/useAccess";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/Callout";
import { transition } from "@/lib/motion";
import { viewAs } from "@/services/accessSession";

/** "Viewing as Bikash Rai — Exit": slides down while an admin previews someone's view. */
export function ViewAsBanner() {
  const { user, override } = useSession();
  const navigate = useNavigate();
  const visible = override === "view-as";
  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 0, y: -16 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -16 }}
          transition={transition}
          className="sticky top-0 z-30 mx-auto w-full max-w-[100rem] px-4 pt-2 md:px-6 print:hidden"
        >
          <Callout
            tone="warning"
            icon={Eye}
            actions={
              <Button
                size="xs"
                shape="pill"
                onClick={() => {
                  const back = user.id;
                  viewAs(null);
                  navigate(`/users/${back}`);
                }}
              >
                <LogOut aria-hidden /> Exit
              </Button>
            }
          >
            <span aria-live="polite">
              Viewing as <strong>{user.name}</strong>. You see what they see.
            </span>
          </Callout>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
