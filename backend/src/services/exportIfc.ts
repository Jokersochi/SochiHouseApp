/**
 * Generates a minimal IFC2X3 file from project parameters.
 * Creates a simple building box based on house dimensions.
 */

export interface IfcParams {
  plotW: number
  plotH: number
  houseW: number
  houseH: number
  floors: number
  floorH: number
  offs: { front: number; back: number; left: number; right: number }
  poolEnabled?: boolean
  parkingEnabled?: boolean
  version?: string
}

function f(v: number): string {
  return v.toFixed(6)
}

export function generateIfc(params: IfcParams): string {
  const { houseW, houseH, floors, floorH } = params
  const depth = floors * floorH

  const ts = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15)
  const fn = `SOCHI_HOUSE_${(params.version || 'v1').replace(/\./g, '_')}.ifc`

  return `ISO-10303-21;
HEADER;
FILE_DESCRIPTION(('Sochi House Project'),'2;1');
FILE_NAME('${fn}','${ts}',(''),(''),'Sochi House','','');
FILE_SCHEMA(('IFC2X3'));
ENDSEC;
DATA;
#1=IFCPROJECT('0',#2,'Sochi House','',$,#3,#4);
#2=IFCOWNERHISTORY(#5,#6,$,.NOCHANGE.,$,$,$,$);
#3=IFCUNITASSIGNMENT((#7,#8));
#4=IFCGEOMETRICREPRESENTATIONCONTEXT($,'Model',3,1.E-5,#9,$);
#5=IFCPERSONANDORGANIZATION(#10,#11,$);
#6=IFCAPPLICATION(#12,'Sochi House','1.0','');
#7=IFCSIUNIT(*,.LENGTHUNIT.,.METRE.);
#8=IFCSIUNIT(*,.AREAUNIT.,.SQUARE_METRE.);
#9=IFCAXIS2PLACEMENT3D(#13,#14,#15);
#10=IFCPERSON($,'User','',$,$,$,$,$);
#11=IFCORGANIZATION($,'Sochi House','',$,$,$);
#12=IFCAPPLICATION(#11,'Backend','1.0','');
#13=IFCCARTESIANPOINT((0.,0.,0.));
#14=IFCDIRECTION((0.,0.,1.));
#15=IFCDIRECTION((1.,0.,0.));
#16=IFCLOCALPLACEMENT($,#17);
#17=IFCAXIS2PLACEMENT3D(#13,#14,#15);
#18=IFCLOCALPLACEMENT(#16,#19);
#19=IFCAXIS2PLACEMENT3D(#13,#14,#15);
#20=IFCSITE('1',$,'Site','',$,#18,#21,$,.ELEMENT.,(0,0,0),(0,0,0),0.,$,$);
#21=IFCBUILDING('2',$,'Building','',$,#22,#23,$,$,$);
#22=IFCLOCALPLACEMENT(#18,#24);
#23=IFCRELAGGREGATES('3',$,$,$,#21,(#25));
#24=IFCAXIS2PLACEMENT3D(#13,#14,#15);
#25=IFCBUILDINGSTOREY('4',$,'Level 1','',$,#26,#27,$,$,${f(floorH)},$);
#26=IFCLOCALPLACEMENT(#22,#28);
#27=IFCRELAGGREGATES('5',$,$,$,#25,(#29));
#28=IFCAXIS2PLACEMENT3D(#13,#14,#15);
#29=IFCBUILDINGELEMENTPROXY('6',$,'Building Proxy','',$,#30,#31,$,$);
#30=IFCLOCALPLACEMENT(#26,#32);
#31=IFCPRODUCTDEFINITIONSHAPE($,$,(#33));
#32=IFCAXIS2PLACEMENT3D(#13,#14,#15);
#33=IFCSHAPEREPRESENTATION(#4,'Body','SweptSolid',(#34));
#34=IFCEXTRUDEDAREASOLID(#35,#36,#37,${f(depth)});
#35=IFCRECTANGLEPROFILEDEF(.AREA.,$,#39,${f(houseW)},${f(houseH)});
#36=IFCAXIS2PLACEMENT3D(#13,#14,#15);
#37=IFCDIRECTION((0.,0.,1.));
#39=IFCAXIS2PLACEMENT2D(#38,#40);
#38=IFCCARTESIANPOINT((0.,0.));
#40=IFCDIRECTION((1.,0.));
#41=IFCRELCONTAINEDINSPATIALSTRUCTURE('7',$,$,$,(#29),#25);
#42=IFCRELCONTAINEDINSPATIALSTRUCTURE('8',$,$,$,(#21),#20);
#43=IFCRELCONTAINEDINSPATIALSTRUCTURE('9',$,$,$,(#20),#1);
ENDSEC;
END-ISO-10303-21;
`
}
