package lk.agrilink.backend.service;

import lk.agrilink.backend.dto.*;
import lk.agrilink.backend.entity.*;
import lk.agrilink.backend.repository.*;
import lk.agrilink.backend.security.UserPrincipal;
import lk.agrilink.backend.exception.*;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.annotation.Isolation;
import java.math.BigDecimal;
import java.net.URI;
import java.util.*;

@Service
public class MarketRateService {
    private static final Set<String> CENTRES=Set.of("Dambulla","Keppetipola","Jaffna","Meegoda","Peliyagoda");
    private static final Set<String> CATEGORIES=Set.of("Vegetables","Rice & Grains","Spices","Fruits","Tea");
    private static final Set<String> DISTRICTS=Set.of("Ampara","Anuradhapura","Badulla","Batticaloa","Colombo","Galle","Gampaha","Hambantota","Jaffna","Kalutara","Kandy","Kegalle","Kilinochchi","Kurunegala","Mannar","Matale","Matara","Monaragala","Mullaitivu","Nuwara Eliya","Polonnaruwa","Puttalam","Ratnapura","Trincomalee","Vavuniya");
    private final MarketRateRepository rates;
    private final MarketRateObservationRepository observations;
    private final UserRepository users;
    private final AdminAuditService audit;
    public MarketRateService(MarketRateRepository rates,MarketRateObservationRepository observations,UserRepository users,AdminAuditService audit){this.rates=rates;this.observations=observations;this.users=users;this.audit=audit;}
    private UUID admin(Authentication auth){
        if(auth==null||!(auth.getPrincipal() instanceof UserPrincipal p))throw new ForbiddenException("Authenticated account required");
        User user=users.findById(p.id()).orElseThrow(()->new ForbiddenException("Account no longer exists"));
        if(user.getRole()!=UserRole.ADMIN||user.getStatus()!=UserStatus.ACTIVE)throw new ForbiddenException("Active ADMIN account required");
        return user.getId();
    }
    private String normalize(String s){return s.trim().replaceAll("\\s+"," ");}
    private String key(String s){return normalize(s).toLowerCase(Locale.ROOT);}
    private String allowed(String s,Set<String> values,String field){
        String n=normalize(s);
        if(!values.contains(n))throw new BadRequestException("Invalid "+field);
        return n;
    }
    private String unit(String raw){
        String n=key(raw);
        if(!n.matches("[a-z][a-z0-9 /-]{0,29}"))throw new BadRequestException("Invalid unit");
        return n;
    }
    private String image(String raw){
        if(raw==null||raw.isBlank())return "";
        try{
            URI u=URI.create(raw.trim());
            if(u.getHost()!=null&&u.getUserInfo()==null&&("https".equalsIgnoreCase(u.getScheme())||"http".equalsIgnoreCase(u.getScheme())))return u.toString();
        }catch(IllegalArgumentException ignored){}
        throw new BadRequestException("Image URL must use HTTP or HTTPS");
    }
    private MarketRate missing(UUID id,boolean lock){
        return (lock?rates.lockById(id):rates.findById(id)).orElseThrow(()->new ApiException(HttpStatus.NOT_FOUND,"Market rate not found"));
    }
    private MarketRateResponse response(MarketRate rate){
        List<MarketRateObservation> rows=observations.findTop7ByRate_IdOrderBySequenceNoDesc(rate.getId());
        MarketRateObservation latest=rows.getFirst();
        BigDecimal change=rows.size()>1?latest.getWholesalePrice().subtract(rows.get(1).getWholesalePrice()):BigDecimal.ZERO;
        List<MarketRateResponse.Point> history=new ArrayList<>();
        for(int i=rows.size()-1;i>=0;i--)history.add(new MarketRateResponse.Point(rows.get(i).getRecordedAt(),rows.get(i).getWholesalePrice()));
        return new MarketRateResponse(rate.getId(),rate.getCropName(),rate.getCropCategory(),rate.getEconomicCentre(),rate.getDistrict(),rate.getUnit(),rate.getImageUrl(),
            latest.getWholesalePrice(),latest.getRetailPrice(),latest.getDirectPrice(),change,change.signum()>0?"UP":change.signum()<0?"DOWN":"STABLE","MANUAL_ADMIN",latest.getRecordedAt(),history);
    }
    @Transactional(readOnly=true,isolation=Isolation.REPEATABLE_READ)
    public List<MarketRateResponse> list(String centre,String category,String search){
        String q=search==null?"":key(search);
        return rates.findAll().stream().filter(r->centre==null||centre.equals("ALL")||r.getEconomicCentre().equals(centre))
            .filter(r->category==null||category.equals("ALL")||r.getCropCategory().equals(category))
            .filter(r->q.isEmpty()||key(r.getCropName()+" "+r.getDistrict()+" "+r.getEconomicCentre()).contains(q))
            .map(this::response).sorted(Comparator.comparing(MarketRateResponse::updatedAt).reversed().thenComparing(MarketRateResponse::id)).toList();
    }
    @Transactional(readOnly=true,isolation=Isolation.REPEATABLE_READ) public MarketRateResponse get(UUID id){return response(missing(id,false));}
    @Transactional
    public MarketRateResponse create(Authentication auth,MarketRateRequest in){
        UUID actor=admin(auth);String name=normalize(in.cropName()),key=key(name),category=allowed(in.cropCategory(),CATEGORIES,"category"),
            centre=allowed(in.economicCentre(),CENTRES,"economic centre"),district=allowed(in.district(),DISTRICTS,"district"),unit=unit(in.unit());
        if(key.length()>150)throw new BadRequestException("Commodity name is too long");
        if(rates.existsByNameKeyAndCropCategoryAndEconomicCentreAndDistrictAndUnit(key,category,centre,district,unit))throw new ConflictException("Market rate already exists for this commodity, hub, district and unit");
        MarketRate r=rates.saveAndFlush(new MarketRate(name,key,category,centre,district,unit,image(in.imageUrl())));
        observations.saveAndFlush(new MarketRateObservation(r,1,in.wholesalePrice(),in.retailMarketPrice(),in.agriLinkDirectPrice(),actor));
        audit.record(auth,"MARKET_PRICE","Created market rate",r.getId(),"Manual market reference created");
        return response(r);
    }
    @Transactional
    public MarketRateResponse update(Authentication auth,UUID id,MarketRateUpdate in){
        UUID actor=admin(auth);MarketRate r=missing(id,true);
        if((in.cropName()!=null&&!key(in.cropName()).equals(key(r.getCropName())))||
            (in.cropCategory()!=null&&!normalize(in.cropCategory()).equals(r.getCropCategory()))||(in.economicCentre()!=null&&!normalize(in.economicCentre()).equals(r.getEconomicCentre()))||
            (in.district()!=null&&!normalize(in.district()).equals(r.getDistrict()))||(in.unit()!=null&&!unit(in.unit()).equals(r.getUnit())))
            throw new ConflictException("Rate identity is immutable; create a separate reference entry");
        if(in.imageUrl()!=null)r.setImageUrl(image(in.imageUrl()));
        MarketRateObservation previous=observations.findTop7ByRate_IdOrderBySequenceNoDesc(id).getFirst();
        BigDecimal w=in.wholesalePrice()==null?previous.getWholesalePrice():in.wholesalePrice(),
            retail=in.retailMarketPrice()==null?previous.getRetailPrice():in.retailMarketPrice(),
            direct=in.agriLinkDirectPrice()==null?previous.getDirectPrice():in.agriLinkDirectPrice();
        if(w.compareTo(previous.getWholesalePrice())!=0||retail.compareTo(previous.getRetailPrice())!=0||direct.compareTo(previous.getDirectPrice())!=0)
            observations.saveAndFlush(new MarketRateObservation(r,previous.getSequenceNo()+1,w,retail,direct,actor));
        audit.record(auth,"MARKET_PRICE","Updated market rate",id,"Manual market reference updated");
        return response(r);
    }
    @Transactional public void delete(Authentication auth,UUID id){admin(auth);rates.delete(missing(id,true));rates.flush();audit.record(auth,"MARKET_PRICE","Deleted market rate",id,"Manual market reference deleted");}
}
