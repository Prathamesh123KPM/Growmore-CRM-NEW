import { motion } from "motion/react";
import { MapPin, BedDouble, Square, ArrowRight } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

interface PropertyProps {
  property: {
    id: number;
    title: string;
    location: string;
    price: string;
    bhk: string;
    image: string;
    tag: string;
    status: string;
  };
}

export default function PropertyCard({ property }: PropertyProps) {
  const navigate = useNavigate();

  return (
    <motion.div
      whileHover={{ y: -10 }}
      transition={{ duration: 0.3 }}
      className="h-full cursor-pointer"
      onClick={() => navigate(`/property/${property.id}`)}
    >
      <Card className="h-full flex flex-col overflow-hidden border-none shadow-lg group rounded-3xl">
        <div className="relative h-64 overflow-hidden">
          <img
            src={property.image}
            alt={property.title}
            className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-110"
            referrerPolicy="no-referrer"
          />
          <Badge className="absolute top-4 left-4 bg-primary text-white border-none font-bold">
            {property.tag}
          </Badge>
          <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex items-end p-6">
            <Button variant="secondary" className="w-full rounded-full font-bold">
              View Details <ArrowRight className="ml-2 w-4 h-4" />
            </Button>
          </div>
        </div>
        <CardContent className="p-6 flex-1">
          <div className="flex justify-between items-start mb-2">
            <h3 className="text-xl font-bold text-primary tracking-tight">{property.title}</h3>
            <span className="text-secondary font-black whitespace-nowrap ml-2 text-sm">{property.price.split(' ')[0]}</span>
          </div>
          <div className="flex items-center gap-1 text-muted-foreground text-xs font-bold uppercase tracking-wider mb-6">
            <MapPin className="w-3.5 h-3.5 text-secondary" /> {property.location}
          </div>
          <div className="flex items-center gap-4 text-xs font-bold text-slate-500 border-t pt-4 uppercase tracking-widest">
            <div className="flex items-center gap-1.5">
              <BedDouble className="w-4 h-4 text-primary" /> {property.bhk}
            </div>
            <div className="flex items-center gap-1.5 ml-auto">
              <Square className="w-4 h-4 text-primary" /> {property.status}
            </div>
          </div>
        </CardContent>
      </Card>
    </motion.div>
  );
}
