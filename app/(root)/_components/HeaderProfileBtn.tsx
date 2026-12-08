"use client";

import LoginButton from "@/components/LoginButton";
import { Show, UserButton } from "@clerk/nextjs";
import { User } from "lucide-react";
import useMounted from "@/hooks/useMounted";

const HeaderProfileBtn = () => {
    const mounted = useMounted();

    // Clerk's components only render after clerk-js loads in the browser, so
    // SSR output differs from the first client render. Wait until mounted.
    if (!mounted) return null;

    return (
        <>
          <UserButton>
            <UserButton.MenuItems>
                <UserButton.Link 
                  label="Profile"
                  labelIcon={<User className="size-4" />}
                  href="/profile"
                />
            </UserButton.MenuItems>
          </UserButton>

          <Show when="signed-out">
            <LoginButton />
          </Show>
        </>
    );
}

export default HeaderProfileBtn;