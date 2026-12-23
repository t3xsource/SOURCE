import type { ComponentType } from 'react'
import {
  Brain,
  Brush,
  Camera,
  CheckSquare,
  Clapperboard,
  Code,
  Film,
  FolderTree,
  Gamepad2,
  Gauge,
  Globe,
  GraduationCap,
  Lock,
  MessageCircle,
  MonitorCheck,
  Palette,
  PenTool,
  Shapes,
  Shield,
  SlidersHorizontal,
  Terminal,
  Wrench
} from 'lucide-react'

type IconComponent = ComponentType<{ size?: number | string }>

/** Category and collection icons are referenced by name in the shared config. */
const REGISTRY: Record<string, IconComponent> = {
  'check-square': CheckSquare,
  code: Code,
  brain: Brain,
  'pen-tool': PenTool,
  camera: Camera,
  film: Film,
  wrench: Wrench,
  gauge: Gauge,
  shield: Shield,
  'folder-tree': FolderTree,
  globe: Globe,
  'gamepad-2': Gamepad2,
  palette: Palette,
  'message-circle': MessageCircle,
  'graduation-cap': GraduationCap,
  shapes: Shapes,
  'monitor-check': MonitorCheck,
  brush: Brush,
  terminal: Terminal,
  lock: Lock,
  'sliders-horizontal': SlidersHorizontal,
  clapperboard: Clapperboard
}

export function iconFor(name: string): IconComponent {
  return REGISTRY[name] ?? Shapes
}
