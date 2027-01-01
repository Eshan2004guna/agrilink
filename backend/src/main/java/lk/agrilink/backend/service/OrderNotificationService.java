package lk.agrilink.backend.service;
import lk.agrilink.backend.dto.OrderNotificationResponse;
import lk.agrilink.backend.entity.*;
import lk.agrilink.backend.exception.*;
import lk.agrilink.backend.repository.*;
import lk.agrilink.backend.security.UserPrincipal;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.util.*;
@Service
public class OrderNotificationService {
    private final OrderNotificationRepository notifications;
    private final UserRepository users;
    public OrderNotificationService(OrderNotificationRepository notifications,UserRepository users){this.notifications=notifications;this.users=users;}
    private UUID active(Authentication auth){
        if(auth==null || !(auth.getPrincipal() instanceof UserPrincipal p))throw new ForbiddenException("Authenticated account required");
        User u=users.findById(p.id()).orElseThrow(()->new ForbiddenException("Account no longer exists"));
        if(u.getStatus()!=UserStatus.ACTIVE)throw new ForbiddenException("Active account required");
        return u.getId();
    }
    private OrderNotification find(Authentication auth,UUID id){return notifications.findByIdAndUser_Id(id,active(auth)).orElseThrow(()->new ApiException(HttpStatus.NOT_FOUND,"Notification not found"));}
    @Transactional(readOnly=true)
    public List<OrderNotificationResponse> list(Authentication auth){return notifications.findAllByUser_IdOrderByCreatedAtDesc(active(auth)).stream().map(n->new OrderNotificationResponse(n.getId(),n.getUser().getId(),n.getTitle(),n.getMessage(),"ORDER",n.isRead(),n.getCreatedAt(),n.getOrder().getId())).toList();}
    @Transactional public void read(Authentication auth,UUID id){find(auth,id).setRead(true);}
    @Transactional public void readAll(Authentication auth){notifications.findAllByUser_IdOrderByCreatedAtDesc(active(auth)).forEach(n->n.setRead(true));}
    @Transactional public void delete(Authentication auth,UUID id){notifications.delete(find(auth,id));}
}
