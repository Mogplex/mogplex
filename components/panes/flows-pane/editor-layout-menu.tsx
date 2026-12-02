"use client"

import { DropdownMenuItem } from "@/components/ui/dropdown-menu"

/** Default items for the header's Layout menu. */
export function EditorLayoutMenuItems({
  onTidy,
  onStraighten,
}: {
  onTidy: () => void
  onStraighten: () => void
}) {
  return (
    <>
      <DropdownMenuItem onSelect={onTidy} className="text-[13px]">
        Tidy graph
      </DropdownMenuItem>
      <DropdownMenuItem onSelect={onStraighten} className="text-[13px]">
        Straighten selection
      </DropdownMenuItem>
    </>
  )
}
