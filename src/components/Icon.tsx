import {
  AlertTriangle,
  ArrowRight,
  Award,
  Bookmark,
  BookOpen,
  Box,
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Cloud,
  CloudOff,
  Coffee,
  Compass,
  Copy,
  Disc3,
  Download,
  Droplet,
  Edit3,
  Eye,
  EyeOff,
  Filter,
  GripVertical,
  HelpCircle,
  Hourglass,
  KeyRound,
  Lightbulb,
  Link2,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  Minus,
  Pause,
  Pencil,
  Play,
  PlayCircle,
  Plus,
  QrCode,
  RefreshCw,
  RotateCcw,
  Scale,
  Search,
  Settings2,
  Share2,
  ShieldCheck,
  SkipForward,
  SlidersHorizontal,
  Sparkles,
  Star,
  Sunrise,
  Tag,
  Thermometer,
  Timer,
  Trash2,
  Unlink,
  Upload,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';

interface IconProps {
  name: string;
  size?: number;
  className?: string;
  filled?: boolean;
}

export function Icon({ name, size = 18, className = '', filled = false }: IconProps) {
  const props = {
    size,
    strokeWidth: filled ? 2.2 : 1.85,
    className: `shrink-0 ${className}`,
    'aria-hidden': true as const,
  };

  switch (name) {
    case 'share':
      return <Share2 {...props} />;
    case 'qr_code':
      return <QrCode {...props} />;
    case 'upload':
    case 'file_upload':
      return <Upload {...props} />;
    case 'search':
      return <Search {...props} />;
    case 'help':
      return <HelpCircle {...props} />;
    case 'compass':
      return <Compass {...props} />;
    case 'arrow_forward':
      return <ArrowRight {...props} />;
    case 'arrow_back_ios_new':
      return <ChevronLeft {...props} />;
    case 'chevron_right':
      return <ChevronRight {...props} />;
    case 'expand_less':
      return <ChevronUp {...props} />;
    case 'wb_twilight':
      return <Sunrise {...props} />;
    case 'local_cafe':
    case 'beans':
    case 'coffee':
    case 'coffee_maker':
      return <Coffee {...props} />;
    case 'calendar_today':
      return <Calendar {...props} />;
    case 'add':
      return <Plus {...props} />;
    case 'remove':
      return <Minus {...props} />;
    case 'filter_vintage':
      return <Filter {...props} />;
    case 'hourglass_top':
    case 'hourglass_bottom':
      return <Hourglass {...props} />;
    case 'tune':
      return <SlidersHorizontal {...props} />;
    case 'thermostat':
      return <Thermometer {...props} />;
    case 'grain':
      return <Sparkles {...props} />;
    case 'water_drop':
      return <Droplet {...props} />;
    case 'scale':
      return <Scale {...props} />;
    case 'timer':
      return <Timer {...props} />;
    case 'refresh':
      return <RefreshCw {...props} />;
    case 'restart_alt':
    case 'replay':
      return <RotateCcw {...props} />;
    case 'award_star':
      return <Award {...props} />;
    case 'check':
      return <Check {...props} />;
    case 'check_circle':
      return <CheckCircle2 {...props} />;
    case 'close':
      return <X {...props} />;
    case 'add_a_photo':
      return <Camera {...props} />;
    case 'menu_book':
      return <BookOpen {...props} />;
    case 'history_edu':
      return <Edit3 {...props} />;
    case 'style':
      return <Tag {...props} />;
    case 'edit':
      return <Pencil {...props} />;
    case 'bookmark':
      return <Bookmark {...props} fill={filled ? 'currentColor' : 'none'} />;
    case 'bookmark_border':
      return <Bookmark {...props} />;
    case 'star':
      return <Star {...props} fill={filled ? 'currentColor' : 'none'} />;
    case 'play_arrow':
      return <Play {...props} fill="currentColor" />;
    case 'pause':
      return <Pause {...props} fill="currentColor" />;
    case 'skip_next':
      return <SkipForward {...props} />;
    case 'psychology_alt':
      return <Lightbulb {...props} />;
    case 'play_circle':
      return <PlayCircle {...props} />;
    case 'delete_outline':
      return <Trash2 {...props} />;
    case 'admin_panel':
      return <ShieldCheck {...props} />;
    case 'fullscreen':
      return <Maximize2 {...props} />;
    case 'fullscreen_exit':
      return <Minimize2 {...props} />;
    case 'visibility':
      return <Eye {...props} />;
    case 'visibility_off':
      return <EyeOff {...props} />;
    case 'expand_less':
    case 'keyboard_arrow_up':
      return <ChevronUp {...props} />;
    case 'expand_more':
    case 'keyboard_arrow_down':
      return <ChevronDown {...props} />;
    case 'settings':
      return <Settings2 {...props} />;
    case 'cube_3d':
      return <Box {...props} />;
    case 'vinyl':
      return <Disc3 {...props} />;
    case 'volume_up':
      return <Volume2 {...props} />;
    case 'volume_off':
      return <VolumeX {...props} />;
    case 'voice_on':
      return <Mic {...props} />;
    case 'voice_off':
      return <MicOff {...props} />;
    case 'drag_indicator':
      return <GripVertical {...props} />;
    case 'cloud':
      return <Cloud {...props} />;
    case 'cloud_off':
      return <CloudOff {...props} />;
    case 'content_copy':
      return <Copy {...props} />;
    case 'download':
      return <Download {...props} />;
    case 'key':
      return <KeyRound {...props} />;
    case 'link':
      return <Link2 {...props} />;
    case 'link_off':
      return <Unlink {...props} />;
    case 'warning':
      return <AlertTriangle {...props} />;
    default:
      return <Coffee {...props} />;
  }
}
